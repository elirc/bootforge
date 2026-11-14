// Key ideas tool: seeds, the per-course gate, generated-set previews and the audit.
// Data: content/key-ideas/<courseId>.json (env BOOTFORGE_KEY_IDEAS overrides the folder); files and folders whose
// name starts with "_" are not live (content/key-ideas/_seed/ holds the machine-cleaned reviewer seeds).
// Logic: server/ideas-core.mjs.
//
//   node tools/key-ideas.mjs --check --course <id> [--use-seed]   the gate: prints "Key ideas valid. ✓" or the errors (exit 1)
//   node tools/key-ideas.mjs --checkpoint <course>[/<module>]       the checkpoint set(s), for a learner who solved everything up to there
//   node tools/key-ideas.mjs --course-review <course>               the course review set
//   node tools/key-ideas.mjs --warmup <course>                      the warm-up set ("Retrieve from course N")
//   node tools/key-ideas.mjs --audit [--strict]                     all live files: coverage table, unknown ids in projects and
//                                                                   mocks, priority-1 ideas with no retrieval site, re-teaching
//   node tools/key-ideas.mjs --seed                                 rewrite content/key-ideas/_seed/ from opus55review/r2/key-ideas-{a,b}.json
// Set previews use the live files plus the seeds of courses that have none (--live-only: live files only).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assignTiers } from '../server/tiers-core.mjs';
import { indexIdeas, ideaErrors, checkpointSet, courseReviewSet, warmupSet, learnerUpTo, missingFormats, formatOf, IDEA_FIELDS } from '../server/ideas-core.mjs';

export const KEY_IDEAS_DIR = path.resolve(process.env.BOOTFORGE_KEY_IDEAS ?? 'content/key-ideas');
const BUILD_DIR = path.resolve(process.env.BOOTFORGE_CONTENT ?? 'content/build');
const META_FILE = path.resolve(process.env.BOOTFORGE_META ?? 'content/course-meta.json');
const ARCHIVE_FILE = path.resolve(process.env.BOOTFORGE_ARCHIVE ?? 'content/archive.json');
const PROJECTS_DIR = path.resolve(process.env.BOOTFORGE_PROJECTS ?? 'content/projects');
const MOCK_CASES_DIR = path.join(path.resolve(process.env.BOOTFORGE_MOCKS ?? 'content/mocks'), 'cases');
export const SEED_DIR = path.join(KEY_IDEAS_DIR, '_seed');

const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const jsonFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort() : []);

/** Built courses as the server serves them: tiers, prerequisites and lesson goals from course-meta, archive flags. */
export function loadCourses() {
  const meta = readJson(META_FILE, {});
  const archive = readJson(ARCHIVE_FILE, {}).courses ?? {};
  return jsonFiles(BUILD_DIR).map((f) => {
    const course = assignTiers(JSON.parse(fs.readFileSync(path.join(BUILD_DIR, f), 'utf8')));
    const extra = meta.courses?.[course.id];
    if (Array.isArray(extra?.prerequisites)) course.prerequisites = extra.prerequisites.filter((id) => typeof id === 'string');
    if (archive[course.id]) course.archived = archive[course.id];
    for (const m of course.modules ?? []) for (const l of m.lessons ?? []) {
      const goal = meta.lessons?.[`${course.id}/${m.id}/${l.id}`];
      if (typeof goal === 'string') l.goal = goal;
    }
    return course;
  }).sort((a, b) => a.order - b.order);
}

/** Project steps' and mock cases' `keyIdeas`, in the shapes indexIdeas takes. */
export function loadSites() {
  const projects = (fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : []).sort()
    .map((dir) => readJson(path.join(PROJECTS_DIR, dir, 'project.json'), null)).filter((p) => p && typeof p.id === 'string')
    .map((p) => ({ id: p.id, steps: (p.steps ?? []).map((s) => ({ id: s.id, keyIdeas: s.keyIdeas })) }));
  const mocks = jsonFiles(MOCK_CASES_DIR).map((f) => readJson(path.join(MOCK_CASES_DIR, f), null)).filter((m) => m && typeof m.id === 'string')
    .map((m) => ({ id: m.id, keyIdeas: m.keyIdeas, followUps: m.followUps, contrast: m.contrast }));
  return { projects, mocks };
}

/** Live ideas files (`{ file, data }`), with problems that are not about the data (bad JSON, name ≠ course). */
export function loadIdeaFiles(dir = KEY_IDEAS_DIR) {
  const files = [];
  const problems = [];
  for (const f of jsonFiles(dir)) {
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
    catch (error) { problems.push(`key-ideas/${f}: not valid JSON (${String(error.message).slice(0, 120)})`); continue; }
    if (data?.course !== f.replace(/\.json$/, '')) problems.push(`key-ideas/${f}: "course" must be ${f.replace(/\.json$/, '')}`);
    files.push({ file: f, data });
  }
  return { files, problems };
}

/**
 * Everything a check needs: courses, sites, live files, seeds, and `foreignIds` (ids and aliases in the seeds of
 * courses without a live file). `useSeedFor`: treat that course's seed as its live file.
 */
export function loadIdeaContext({ useSeedFor, withSeeds = false } = {}) {
  const courses = loadCourses();
  const sites = loadSites();
  const live = loadIdeaFiles();
  const seeds = loadIdeaFiles(SEED_DIR).files.map((f) => f.data).filter((d) => d && typeof d.course === 'string');
  const liveData = live.files.map((f) => f.data).filter((d) => d && typeof d.course === 'string');
  const liveFileCourses = new Set(liveData.map((d) => d.course));
  if (useSeedFor && !liveData.some((d) => d.course === useSeedFor)) {
    const seed = seeds.find((d) => d.course === useSeedFor);
    if (seed) liveData.push(seed);
  }
  const liveCourses = new Set(liveData.map((d) => d.course));
  const foreignSeeds = seeds.filter((d) => !liveCourses.has(d.course));
  const foreignIds = new Set(foreignSeeds.flatMap((d) => Object.values(d.modules ?? {}).flat().flatMap((idea) => [idea?.id, ...(idea?.aliases ?? [])])).filter((x) => typeof x === 'string'));
  const files = withSeeds ? [...liveData, ...foreignSeeds] : liveData;
  const index = indexIdeas(files, courses, sites);
  return { courses, sites, index, liveCourses, liveFileCourses, seedCourses: new Set(foreignSeeds.map((d) => d.course)), foreignIds, problems: live.problems };
}

// ---- Seeds ----

const JUDGEMENT = /\b(choose|pick|prefer|decide|only when|instead of|rather than| vs |not )\b/i;

/** Builds the seed files from the two reviewer files (pure apart from the inputs). */
export function buildSeeds(a, b, courses) {
  const exercises = new Map();
  for (const c of courses) for (const m of c.modules ?? []) for (const l of m.lessons ?? []) for (const ex of l.exercises ?? []) exercises.set(ex.id, ex);
  const coreCode = (id) => { const ex = exercises.get(id); return Boolean(ex && ex.tier === 'core' && ex.type === 'code'); };
  const out = new Map();
  const notes = { merged: [], duplicates: [], moved: [], derived: 0 };
  const clean = (idea) => Object.fromEntries(IDEA_FIELDS.filter((k) => idea[k] !== undefined).map((k) => [k, idea[k]]));
  const add = (courseId, moduleId, idea) => {
    if (!out.has(courseId)) out.set(courseId, { course: courseId, modules: {} });
    const mods = out.get(courseId).modules;
    (mods[moduleId] ??= []).push(idea);
  };
  const losers = new Map(); // loser id -> survivor id
  for (const [courseId, course] of Object.entries(a.courses ?? {})) for (const [moduleId, list] of Object.entries(course.modules ?? {})) for (const idea of list) {
    const target = idea.mergeInto ?? idea.duplicateOf;
    if (typeof target === 'string' && !/\(new\)/.test(target)) {
      losers.set(idea.id, target);
      (idea.mergeInto ? notes.merged : notes.duplicates).push(`${idea.id} -> ${target}`);
      continue;
    }
    if (typeof idea.mergeInto === 'string') notes.moved.push({ id: idea.id, to: idea.mergeInto.replace(/\s*\(new\)\s*$/, '') });
    add(courseId, moduleId, clean(idea));
  }
  for (const [courseId, course] of Object.entries(b.courses ?? {})) for (const [moduleId, list] of Object.entries(course.modules ?? {})) for (const idea of list) {
    const ids = Array.isArray(idea.exercises) ? idea.exercises : [];
    const priority = coreCode(ids[0]) ? 1 : 2;
    const kind = JUDGEMENT.test(String(idea.idea ?? '')) ? 'judgement' : ids.some(coreCode) ? 'pattern' : 'concept';
    notes.derived++;
    add(courseId, moduleId, clean({ ...idea, priority, kind }));
  }
  // Resolve the losers: chains end at a survivor; the survivor carries the old ids as aliases.
  const all = new Map([...out.values()].flatMap((f) => Object.values(f.modules).flat().map((idea) => [idea.id, idea])));
  const final = (id) => { let cur = id; const seen = new Set(); while (losers.has(cur) && !seen.has(cur)) { seen.add(cur); cur = losers.get(cur); } return cur; };
  const unresolved = [];
  for (const loser of losers.keys()) {
    const survivor = all.get(final(loser));
    if (!survivor) { unresolved.push(`${loser} -> ${final(loser)}`); continue; }
    survivor.aliases = [...new Set([...(survivor.aliases ?? []), loser])];
  }
  for (const idea of all.values()) if (typeof idea.retrieves === 'string' && losers.has(idea.retrieves)) idea.retrieves = final(idea.retrieves);
  // Uniqueness across every seed file.
  const seen = new Map();
  const clashes = [];
  for (const idea of all.values()) for (const id of [idea.id, ...(idea.aliases ?? [])]) {
    if (seen.has(id)) clashes.push(`${id} (${seen.get(id)} and ${idea.id})`);
    else seen.set(id, idea.id);
  }
  return { files: [...out.values()].sort((x, y) => x.course.localeCompare(y.course)), notes, unresolved, clashes, ideas: all.size };
}

function writeSeeds() {
  const a = readJson(path.resolve('opus55review/r2/key-ideas-a.json'), null);
  const b = readJson(path.resolve('opus55review/r2/key-ideas-b.json'), null);
  if (!a || !b) { console.error('opus55review/r2/key-ideas-a.json and key-ideas-b.json are needed'); process.exit(1); }
  const courses = loadCourses();
  const { files, notes, unresolved, clashes, ideas } = buildSeeds(a, b, courses);
  if (clashes.length || unresolved.length) {
    for (const c of clashes) console.error(`  - duplicate id: ${c}`);
    for (const u of unresolved) console.error(`  - merge target missing: ${u}`);
    process.exit(1);
  }
  fs.mkdirSync(SEED_DIR, { recursive: true });
  for (const f of fs.readdirSync(SEED_DIR)) if (f.endsWith('.json')) fs.rmSync(path.join(SEED_DIR, f));
  for (const file of files) fs.writeFileSync(path.join(SEED_DIR, `${file.course}.json`), `${JSON.stringify(file, null, 2)}\n`);
  fs.writeFileSync(path.join(SEED_DIR, '_projects.json'), `${JSON.stringify(b.projects ?? {}, null, 2)}\n`);
  fs.writeFileSync(path.join(SEED_DIR, '_mocks.json'), `${JSON.stringify(b.mocks ?? {}, null, 2)}\n`);
  fs.writeFileSync(path.join(SEED_DIR, '_moves.json'), `${JSON.stringify({ _doc: 'Ideas the reviewers marked "mergeInto <survivor course>/<module> (new)": seeded under their old course; the owning content agent moves them (new id in the survivor, old id in aliases).', moves: notes.moved }, null, 2)}\n`);
  console.log(`Wrote ${files.length} seed files (${ideas} ideas) to ${path.relative(process.cwd(), SEED_DIR)}`);
  console.log(`  merged into a survivor (old id kept as alias): ${notes.merged.length}; duplicates resolved: ${notes.duplicates.length}; moves left to the owner: ${notes.moved.length}; b ideas with derived priority/kind: ${notes.derived}`);
}

// ---- Printing sets ----

function printSet(index, set, seedCourses) {
  const missing = missingFormats(index, set);
  console.log(`\n${set.title}  [${set.kind}${set.moduleId ? ` ${set.courseId}/${set.moduleId}` : ` ${set.courseId}`}]`);
  console.log(`  ${set.items.length} items · about ${set.minutes} min · ${set.available ? 'available' : `not available: ${set.reason}`}${missing.length ? ` · MISSING ${missing.join(', ')}` : ''}`);
  if (set.available === false && set.reason && set.items.length) console.log(`  (${set.reason})`);
  set.items.forEach((item, i) => {
    const info = index.exercises.get(item.exerciseId);
    const idea = index.get(item.ideaId);
    const fmt = formatOf(info?.ex);
    console.log(`  ${String(i + 1).padStart(2)}. ${item.mode.padEnd(10)} ${`${info?.ex.type}/${fmt}`.padEnd(16)} ${(info?.ex.tier ?? '?').padEnd(9)} ${item.exerciseId}`);
    console.log(`      idea ${item.ideaId} (P${idea?.priority} ${idea?.kind})${item.interleaved ? ' · interleaved' : ''}${seedCourses.has(idea?.courseId) ? ' · from a seed' : ''}`);
  });
}

// ---- Audit ----

function audit(strict) {
  const ctx = loadIdeaContext();
  const { index, courses, foreignIds, sites } = ctx;
  const seedIndex = indexIdeas(loadIdeaFiles(SEED_DIR).files.map((f) => f.data), courses, {});
  const problems = [...ctx.problems];
  const { errors, warnings } = ideaErrors(index, courses, { foreignIds });
  console.log('order course                        ideas  P1  P1-core-code  no-core  all-written  no-site  optional-only  re-taught  errors');
  const rows = [];
  for (const course of courses) {
    const ideas = index.ideas.filter((idea) => idea.courseId === course.id);
    if (!ideas.length) continue;
    const coreOf = (idea) => index.poolOf(idea.id).map((id) => index.exercises.get(id)).filter((info) => (idea.lessons ?? []).includes(info.lesson) && info.ex.tier === 'core');
    const sitesOf = (idea) => index.sitesOf(idea.id);
    const optionalOnly = ideas.filter((idea) => { const s = sitesOf(idea); return s.length && s.every((site) => site.kind === 'exercise' && site.tier !== 'core'); }).length;
    const retaught = new Set(warnings.filter((w) => / re-teaches /.test(w)).map((w) => w.match(/ re-teaches (\S+)/)[1]).filter((id) => id.startsWith(`${course.id}/`))).size;
    const row = {
      course, ideas: ideas.length, p1: ideas.filter((i) => i.priority === 1).length,
      p1CoreCode: ideas.filter((i) => i.priority === 1 && coreOf(i).some((info) => info.ex.type === 'code')).length,
      noCore: ideas.filter((i) => !coreOf(i).length).length,
      allWritten: ideas.filter((i) => { const p = index.poolOf(i.id); return p.length && p.every((id) => index.exercises.get(id).ex.type === 'written'); }).length,
      noSite: ideas.filter((i) => !sitesOf(i).length).length, optionalOnly, retaught,
      errors: errors.filter((e) => e.startsWith(`${course.id}/`) || e.startsWith(`key-ideas/${course.id}`)).length,
    };
    rows.push(row);
    console.log(`${String(course.order).padStart(5)} ${course.id.padEnd(29)} ${String(row.ideas).padStart(5)} ${String(row.p1).padStart(3)} ${String(row.p1CoreCode).padStart(13)} ${String(row.noCore).padStart(8)} ${String(row.allWritten).padStart(12)} ${String(row.noSite).padStart(8)} ${String(row.optionalOnly).padStart(14)} ${String(row.retaught).padStart(10)} ${String(row.errors).padStart(7)}`);
  }
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  console.log(`total: ${rows.length} live files, ${sum('ideas')} ideas, ${sum('p1')} priority 1; ${sum('noSite')} with no retrieval site; ${sum('noCore')} with no core item`);

  // Ids in projects, mocks and exercises' `retrieves` that resolve nowhere, or only in a seed.
  const unknown = [];
  const intoSeeds = [];
  for (const site of index.unknownSites) {
    const where = site.kind === 'exercise' ? site.ref : site.ref;
    if (foreignIds.has(site.id) || seedIndex.resolve(site.id)) intoSeeds.push(`${where}: ${site.id}`);
    else unknown.push(`${where}: ${site.id}`);
  }
  console.log(`\nUnknown key idea ids in project steps, mock cases and retrieve() items: ${unknown.length}`);
  for (const line of unknown) console.log(`  - ${line}`);
  console.log(`References that resolve only in a seed (fix before deleting _seed/): ${intoSeeds.length}`);
  for (const line of intoSeeds.slice(0, 40)) console.log(`  - ${line}`);
  if (intoSeeds.length > 40) console.log(`  … ${intoSeeds.length - 40} more`);

  const p1NoSite = index.ideas.filter((idea) => idea.priority === 1 && !index.sitesOf(idea.id).length);
  console.log(`\nPriority-1 ideas with no retrieval site: ${p1NoSite.length}`);
  for (const idea of p1NoSite.slice(0, 60)) console.log(`  - ${idea.id}`);
  if (p1NoSite.length > 60) console.log(`  … ${p1NoSite.length - 60} more`);
  const p1NoCore = errors.filter((e) => /priority-1 (pattern )?idea has no core/.test(e));
  console.log(`Priority-1 ideas without a core item (or core code for patterns): ${p1NoCore.length}`);
  for (const line of p1NoCore) console.log(`  - ${line}`);

  const reteach = warnings.filter((w) => / re-teaches /.test(w));
  console.log(`\nRe-teach detector: ${reteach.length} later lessons re-teach a live idea with no retrieve() item`);
  for (const line of reteach.slice(0, 60)) console.log(`  - ${line}`);
  if (reteach.length > 60) console.log(`  … ${reteach.length - 60} more`);

  const missingFiles = courses.filter((c) => !c.archived && !ctx.liveCourses.has(c.id)).map((c) => c.id);
  console.log(`\nActive courses without a live ideas file: ${missingFiles.length}${missingFiles.length ? ` (${missingFiles.join(', ')})` : ''}`);
  const otherErrors = errors.filter((e) => !p1NoCore.includes(e));
  if (problems.length || otherErrors.length) {
    console.log(`\n${problems.length + otherErrors.length} other ERRORS in live files:`);
    for (const line of [...problems, ...otherErrors]) console.log(`  - ${line}`);
  }
  void sites;
  if (strict) {
    const failed = unknown.length + intoSeeds.length + p1NoSite.length + p1NoCore.length + problems.length + otherErrors.length;
    if (failed) { console.error(`\n--strict: ${failed} problem(s) (unknown ids, seed references, priority-1 ideas without a core item or a retrieval site, file errors).`); process.exit(1); }
    console.log('\n--strict: audit clean. ✓');
  }
}

// ---- CLI ----
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const liveOnly = args.includes('--live-only');
  if (args.includes('--seed')) writeSeeds();
  else if (args.includes('--check')) {
    const courseId = value('--course');
    if (!courseId) { console.error('--check needs --course <id>'); process.exit(1); }
    const useSeed = args.includes('--use-seed');
    const ctx = loadIdeaContext({ useSeedFor: useSeed ? courseId : undefined });
    if (!ctx.courses.some((c) => c.id === courseId)) { console.error(`unknown course ${courseId} (no content/build/${courseId}.json)`); process.exit(1); }
    const hasFile = ctx.index.files.some((f) => f.course === courseId);
    const { errors, warnings } = ideaErrors(ctx.index, ctx.courses, { courseId, foreignIds: ctx.foreignIds });
    const problems = ctx.problems.filter((p) => p.startsWith(`key-ideas/${courseId}.json`));
    if (!hasFile) errors.unshift(`${courseId}: no key ideas file (content/key-ideas/${courseId}.json)${fs.existsSync(path.join(SEED_DIR, `${courseId}.json`)) ? '; promote the seed in content/key-ideas/_seed/ (try --use-seed)' : ''}`);
    const ideas = ctx.index.ideas.filter((idea) => idea.courseId === courseId);
    console.log(`${courseId}: ${ideas.length} key ideas in ${new Set(ideas.map((i) => i.moduleId)).size} modules${useSeed ? ' (seed)' : ''}`);
    if (warnings.length) { console.warn(`\n${warnings.length} WARNINGS:`); for (const w of warnings) console.warn(`  - ${w}`); }
    const all = [...problems, ...errors];
    if (all.length) { console.error(`\n${all.length} ERRORS:`); for (const e of all) console.error(`  - ${e}`); process.exit(1); }
    console.log('\nKey ideas valid. ✓');
  } else if (value('--checkpoint') || value('--course-review') || value('--warmup')) {
    const target = value('--checkpoint') ?? value('--course-review') ?? value('--warmup');
    const [courseId, moduleId] = target.split('/');
    const ctx = loadIdeaContext({ useSeedFor: liveOnly ? undefined : courseId, withSeeds: !liveOnly });
    const { index } = ctx;
    if (!index.courseById.has(courseId)) { console.error(`unknown course ${courseId}`); process.exit(1); }
    const fromSeed = !ctx.liveFileCourses.has(courseId);
    const seedCourses = liveOnly ? new Set() : new Set([...ctx.seedCourses, ...(fromSeed ? [courseId] : [])]);
    if (fromSeed) console.log(`(${courseId} has no live file${liveOnly ? '' : '; using its seed'})`);
    if (value('--checkpoint')) {
      const mods = moduleId && moduleId !== '*' ? [moduleId] : [...index.modules.values()].filter((m) => m.courseId === courseId && index.byModule.has(m.key)).map((m) => m.moduleId);
      if (!mods.length) console.log(`${courseId}: no module has key ideas`);
      for (const m of mods) printSet(index, checkpointSet(index, courseId, m, learnerUpTo(index, courseId, m)), seedCourses);
    } else if (value('--course-review')) printSet(index, courseReviewSet(index, courseId, learnerUpTo(index, courseId, '*')), seedCourses);
    else printSet(index, warmupSet(index, courseId, learnerUpTo(index, courseId)), seedCourses);
  } else if (args.includes('--audit')) audit(args.includes('--strict'));
  else {
    console.log('usage: node tools/key-ideas.mjs --check --course <id> [--use-seed] | --checkpoint <course>[/<module>] | --course-review <course> | --warmup <course> | --audit [--strict] | --seed');
    process.exit(1);
  }
}
