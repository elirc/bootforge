#!/usr/bin/env node
// Wave-15 phase-3 merge of the agents' shared data (opus55review/impl/<agent>.json) into the lead-only files.
// Re-runnable: course-meta.json and archive.json are rebuilt from a baseline snapshot plus every finished agent's
// JSON (in a fixed order, later wins per field), so running it again after more agents finish gives the same
// result as one run at the end. The CONTENT_GUIDE.md and README.md sections live between markers and are
// regenerated. Key-idea and project edits are idempotent edits of the current files.
//
//   node tools/merge-impl.mjs            dry run: report what would change and every open request
//   node tools/merge-impl.mjs --write    write the files
//   node tools/merge-impl.mjs --stale    list builds older than their sources (courses of running agents marked)
//   --skip c16a,c18    treat these agents as unfinished   --include c17a    treat these as finished
//
// "Finished" = impl/<agent>.md exists (agents write their notes last). Lead decisions go in impl/int1.json (merged
// last). shared/tracks.ts is not edited here (its `paths` requests are free text): they are printed for the lead.
//
// Sources and what is merged:
//   meta.courses / meta.lessons → content/course-meta.json (field by field); metaRemove.lessons, lessonMoves
//   archive → content/archive.json (field by field; an entry for a course owned by an unfinished agent waits)
//   guide → CONTENT_GUIDE.md, readme → README.md (marker blocks)
//   ideaRenames / ideaMoves → project.json step keyIdeas; projectKeyIdeas (c07r) → appended to step keyIdeas
//   int1.json laterCourses → content/key-ideas/<course>.json
// Lesson goals for lessons that are not in the current build are dropped (kept and reported for courses whose
// owning agent is unfinished).
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const REPO = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const IMPL = path.join(REPO, 'opus55review', 'impl');
const BASELINE = path.join(IMPL, 'int1-baseline');
const META_FILE = path.join(REPO, 'content', 'course-meta.json');
const ARCHIVE_FILE = path.join(REPO, 'content', 'archive.json');
const GUIDE_FILE = path.join(REPO, 'content', 'CONTENT_GUIDE.md');
const README_FILE = path.join(REPO, 'README.md');
const BUILD = path.join(REPO, 'content', 'build');
const SRC = path.join(REPO, 'content', 'src');
const IDEAS = path.join(REPO, 'content', 'key-ideas');
const PROJECTS = path.join(REPO, 'content', 'projects');
const TODAY = '2026-11-14';

const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const listArg = (name) => (args.includes(name) ? String(args[args.indexOf(name) + 1] ?? '').split(',').filter(Boolean) : []);
const SKIP = new Set(listArg('--skip'));
const INCLUDE = new Set(listArg('--include'));

// Merge order: batch-1 engine/tooling agents, then content agents in wave order, then unknown files, then int1.
const ORDER = [
  'v-grader', 'f-formats', 'm-mock', 'e1-engine', 'e2-daily', 'p-projects', 'p2-projects',
  'x1', 'k1', 'k2', 'k3', 'k4', 'pj1', 'pj2',
  'c02', 'c07', 'c01-r2', 'c03-r2', 'c04-r2', 'c05-r2', 'c07r', 'c06-r2', 'c08-r2', 'c11-r2', 'c12-r2',
  'c13a', 'c13b', 'c14', 'c15', 'c16a', 'c19b', 'c16b', 'c17a', 'c17b', 'c18', 'c19a', 'c20',
];
const LAST = 'int1';
// Courses (and their archive entries, lesson goals and builds) owned by round-2 wave-4/5 content agents.
const OWNERS = {
  c16a: ['design-mock-loops', 'system-design-case-studies', 'system-design-crud-cases'],
  c16b: ['design-follow-ups'],
  c17a: ['design-leveling', 'architecture-decisions', 'distributed-data', 'system-design-interview'],
  c17b: ['production-architecture', 'security-architecture', 'critique-design', 'architecture-evolution'],
  c18: ['interview-coding', 'interview-concepts', 'project-task-api', 'read-codebase', 'code-reading', 'project-inventory', 'project-expenses'],
  c19a: ['crud-updates', 'crud-lists', 'crud-relations'],
  c19b: ['read-js', 'read-ts', 'read-react', 'read-node'],
  c20: ['ai-assisted-dev'],
  // xc1 (house-convention alignment): these courses and the task-api project (entries 'project:<id>').
  xc1: ['express-api', 'fullstack-crud', 'crud-updates', 'project:task-api'],
};
const finished = (agent) => !SKIP.has(agent) && (INCLUDE.has(agent) || agent === LAST || fs.existsSync(path.join(IMPL, `${agent}.md`)));
const ownerOf = (courseId) => Object.keys(OWNERS).find((agent) => OWNERS[agent].includes(courseId) && !finished(agent)) ?? Object.keys(OWNERS).find((agent) => OWNERS[agent].includes(courseId));
const ownerRunning = (courseId) => Object.keys(OWNERS).some((agent) => OWNERS[agent].includes(courseId) && !finished(agent));

// ---- JSON in the repo's hand style ----
function formatJson(value, multiline = () => false) {
  const render = (v, indent, key) => {
    const pad = '  '.repeat(indent + 1), end = '  '.repeat(indent);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every((x) => x === null || typeof x !== 'object') && !multiline(key)) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
      return `[\n${v.map((x) => pad + render(x, indent + 1, key)).join(',\n')}\n${end}]`;
    }
    if (v && typeof v === 'object') {
      const entries = Object.entries(v);
      if (!entries.length) return '{}';
      return `{\n${entries.map(([k, x]) => `${pad}${JSON.stringify(k)}: ${render(x, indent + 1, k)}`).join(',\n')}\n${end}}`;
    }
    return JSON.stringify(v);
  };
  return render(value, 0, null) + '\n';
}
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const changes = [];
const notes = [];
function save(file, text) {
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (before === text) return;
  changes.push(path.relative(REPO, file).replace(/\\/g, '/'));
  if (WRITE) fs.writeFileSync(file, text);
}

// ---- Sources ----
const files = fs.readdirSync(IMPL).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
const known = new Set([...ORDER, LAST]);
const ordered = [...ORDER.filter((a) => files.includes(a)), ...files.filter((a) => !known.has(a)).sort(), ...(files.includes(LAST) ? [LAST] : [])];
const sources = [];
for (const agent of ordered) {
  if (!finished(agent)) { notes.push(`source ${agent}.json: skipped (no ${agent}.md yet, agent unfinished)`); continue; }
  try { sources.push({ agent, data: readJson(path.join(IMPL, `${agent}.json`)) }); }
  catch (error) { notes.push(`source ${agent}.json: NOT valid JSON (${error.message}); skipped`); }
}

// ---- Builds: course order and lesson keys ----
const courseFiles = fs.readdirSync(SRC).filter((f) => f.endsWith('.course.mjs')).sort();
const courseOrder = new Map(courseFiles.map((f) => [f.replace(/^\d+-/, '').replace(/\.course\.mjs$/, ''), Number(f.slice(0, 2))]));
const builds = new Map();
for (const f of fs.readdirSync(BUILD).filter((x) => x.endsWith('.json'))) {
  const course = readJson(path.join(BUILD, f));
  builds.set(course.id, course);
  if (!courseOrder.has(course.id)) courseOrder.set(course.id, course.order ?? 999);
}
const lessonOrder = new Map();
for (const [id, course] of builds) {
  let n = 0;
  for (const m of course.modules) for (const l of m.lessons) lessonOrder.set(`${id}/${m.id}/${l.id}`, n++);
}

// ---- Baseline ----
if (!fs.existsSync(BASELINE)) {
  fs.mkdirSync(BASELINE, { recursive: true });
  fs.copyFileSync(META_FILE, path.join(BASELINE, 'course-meta.json'));
  fs.copyFileSync(ARCHIVE_FILE, path.join(BASELINE, 'archive.json'));
  notes.push('baseline: saved the current course-meta.json and archive.json to opus55review/impl/int1-baseline/ (rebuilt from it on every run)');
}
const meta = readJson(path.join(BASELINE, 'course-meta.json'));
const archive = readJson(path.join(BASELINE, 'archive.json'));
meta.courses ??= {};
meta.lessons ??= {};
archive.courses ??= {};

// ---- meta ----
const goalFrom = new Map();
for (const { agent, data } of sources) {
  for (const [id, fields] of Object.entries(data.meta?.courses ?? {})) {
    if (!fields || typeof fields !== 'object') continue;
    meta.courses[id] = { ...(meta.courses[id] ?? {}) };
    for (const key of ['summary', 'outcomes', 'prerequisites']) if (fields[key] !== undefined) meta.courses[id][key] = fields[key];
    for (const key of Object.keys(fields)) if (!['summary', 'outcomes', 'prerequisites'].includes(key)) notes.push(`${agent}: meta.courses.${id}.${key} is not a course-meta field; ignored`);
  }
  for (const [key, goal] of Object.entries(data.meta?.lessons ?? {})) {
    if (typeof goal !== 'string') continue;
    meta.lessons[key] = goal;
    goalFrom.set(key, agent);
  }
  for (const [from, to] of Object.entries(data.lessonMoves ?? {})) {
    if (typeof to !== 'string') continue;
    if (meta.lessons[from] !== undefined && meta.lessons[to] === undefined) meta.lessons[to] = meta.lessons[from];
    delete meta.lessons[from];
  }
  for (const key of data.metaRemove?.lessons ?? []) delete meta.lessons[key];
}
// prerequisiteMap (int1): an archived prerequisite replaced by its successor in every course entry.
for (const { data } of sources) for (const [from, to] of Object.entries(data.prerequisiteMap ?? {})) {
  if (from.startsWith('_')) continue;
  for (const [id, fields] of Object.entries(meta.courses)) {
    if (!Array.isArray(fields.prerequisites) || !fields.prerequisites.includes(from)) continue;
    fields.prerequisites = [...new Set(fields.prerequisites.flatMap((pre) => (pre === from ? (to && to !== id ? [to] : []) : [pre])))];
  }
}
// Prerequisites must be courses; an archived prerequisite is reported.
for (const [id, fields] of Object.entries(meta.courses)) {
  for (const pre of fields.prerequisites ?? []) {
    if (!courseOrder.has(pre)) notes.push(`course-meta: ${id} lists prerequisite ${pre}, which is not a course`);
    else if (courseOrder.get(pre) > (courseOrder.get(id) ?? 0)) notes.push(`course-meta: ${id} (order ${courseOrder.get(id)}) lists a later course ${pre} (order ${courseOrder.get(pre)}) as prerequisite`);
  }
}
// Stale lesson goals.
const dropped = [], keptRunning = [];
for (const key of Object.keys(meta.lessons)) {
  if (lessonOrder.has(key)) continue;
  const courseId = key.split('/')[0];
  if (ownerRunning(courseId)) { keptRunning.push(key); continue; }
  dropped.push(`${key}${goalFrom.has(key) ? ` (goal from ${goalFrom.get(key)})` : ''}`);
  delete meta.lessons[key];
}
// Order: courses by course order; lessons by course order, then build order (unknown lessons last, by key).
const byCourseOrder = (a, b) => (courseOrder.get(a) ?? 999) - (courseOrder.get(b) ?? 999) || a.localeCompare(b);
const courseIds = Object.keys(meta.courses).sort(byCourseOrder);
const lessonKeys = Object.keys(meta.lessons).sort((a, b) => byCourseOrder(a.split('/')[0], b.split('/')[0])
  || (lessonOrder.get(a) ?? 1e9) - (lessonOrder.get(b) ?? 1e9) || a.localeCompare(b));
{
  // course-meta.json keeps outcomes one per line and a blank line between the lesson-goal groups of each course.
  const coursesText = formatJson(Object.fromEntries(courseIds.map((id) => [id, meta.courses[id]])), (key) => key === 'outcomes').trimEnd()
    .split('\n').map((line, i) => (i === 0 ? line : `  ${line}`)).join('\n');
  const groups = [];
  for (const key of lessonKeys) {
    const c = key.split('/')[0];
    if (!groups.length || groups[groups.length - 1].course !== c) groups.push({ course: c, lines: [] });
    groups[groups.length - 1].lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(meta.lessons[key])}`);
  }
  const lessonsText = groups.map((g) => g.lines.join(',\n')).join(',\n\n');
  for (const key of Object.keys(meta)) if (key !== 'courses' && key !== 'lessons') notes.push(`course-meta: top-level key ${key} is not kept (only courses and lessons are)`);
  const text = `{\n  "courses": ${coursesText},\n  "lessons": {\n${lessonsText}\n  }\n}\n`;
  JSON.parse(text);
  save(META_FILE, text);
}

// ---- archive ----
for (const { agent, data } of sources) {
  for (const [id, entry] of Object.entries(data.archive ?? {})) {
    if (!entry || typeof entry !== 'object') continue;
    const owner = ownerOf(id);
    if (owner && owner !== agent && !finished(owner)) { notes.push(`archive ${id} from ${agent}: waits for its owner ${owner}`); continue; }
    if (/^PENDING/.test(String(entry.reason ?? ''))) { notes.push(`archive ${id} from ${agent}: a PENDING placeholder; ignored`); continue; }
    if (!builds.has(id)) { notes.push(`archive ${id} from ${agent}: not a built course; ignored`); continue; }
    const current = archive.courses[id] ?? {};
    archive.courses[id] = {
      date: entry.date ?? current.date ?? TODAY,
      reason: entry.reason ?? current.reason,
      replacedBy: entry.replacedBy ?? current.replacedBy ?? [],
    };
  }
}
for (const [id, entry] of Object.entries(archive.courses)) {
  for (const to of entry.replacedBy ?? []) {
    if (!builds.has(to) && !courseOrder.has(to)) notes.push(`archive ${id}: replacedBy ${to} is not a course yet`);
    else if (archive.courses[to]) notes.push(`archive ${id}: replacedBy ${to}, which is archived too`);
  }
}
{
  const ordered = Object.fromEntries(Object.keys(archive.courses).sort((a, b) => {
    const da = archive.courses[a].date ?? '', db = archive.courses[b].date ?? '';
    return da.localeCompare(db) || byCourseOrder(a, b);
  }).map((id) => [id, archive.courses[id]]));
  save(ARCHIVE_FILE, formatJson({ ...archive, courses: ordered }));
}

// ---- guide and readme marker blocks ----
function markerBlock(file, field, title, intro) {
  const begin = `<!-- merge-impl:${field}:begin -->`, end = `<!-- merge-impl:${field}:end -->`;
  const parts = [];
  for (const { agent, data } of sources) {
    const text = typeof data[field] === 'string' ? data[field].trim() : '';
    if (!text) continue;
    // Headings shift so the text's top level is "###" (one below the section); a text without a heading gets one.
    let body = text.replace(/\r\n/g, '\n');
    const levels = [...body.matchAll(/^(#{1,6}) /gm)].map((m) => m[1].length);
    const shift = levels.length ? 3 - Math.min(...levels) : 0;
    if (shift) body = body.replace(/^(#{1,6}) /gm, (m, hashes) => `${'#'.repeat(Math.min(6, Math.max(3, hashes.length + shift)))} `);
    if (!/^#{3,6} /.test(body)) body = `### Notes from ${agent}\n\n${body}`;
    parts.push(`<!-- from opus55review/impl/${agent}.json -->\n${body}`);
  }
  const block = `${begin}\n## ${title}\n\n${intro}\n\n${parts.join('\n\n')}\n${end}`;
  const raw = fs.readFileSync(file, 'utf8');
  const nl = raw.includes('\r\n') ? '\r\n' : '\n';
  const text = raw.replace(/\r\n/g, '\n');
  let next;
  const i = text.indexOf(begin), j = text.indexOf(end);
  if (i >= 0 && j > i) next = text.slice(0, i) + block + text.slice(j + end.length);
  else next = `${text.trimEnd()}\n\n${block}\n`;
  save(file, next.replace(/\n/g, nl));
}
markerBlock(GUIDE_FILE, 'guide', 'Wave 15 additions (merged from the agents\' notes)',
  'Merged by `tools/merge-impl.mjs` from each agent\'s `guide` field; the details and contracts are in `opus55review/impl/<agent>.md`. Edit the source JSON and re-run the script rather than editing this block.');
markerBlock(README_FILE, 'readme', 'What changed in wave 15',
  'Merged by `tools/merge-impl.mjs` from the agents\' `readme` notes (details in `opus55review/impl/<agent>.md`).');

// ---- key ideas ----
const ideaFiles = new Map();
for (const f of fs.readdirSync(IDEAS).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) ideaFiles.set(f.replace(/\.json$/, ''), readJson(path.join(IDEAS, f)));
const liveIdeas = new Map();
for (const [course, file] of ideaFiles) for (const ideas of Object.values(file.modules ?? {})) for (const idea of ideas) liveIdeas.set(idea.id, { course, idea });
const aliasOf = new Map();
for (const [id, { idea }] of liveIdeas) for (const alias of idea.aliases ?? []) aliasOf.set(alias, id);
const seedIds = new Set();
const SEED = path.join(IDEAS, '_seed');
if (fs.existsSync(SEED)) for (const f of fs.readdirSync(SEED).filter((x) => x.endsWith('.json'))) {
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.id === 'string' && /^[\w-]+\/[\w-]+\/[\w-]+$/.test(v.id)) seedIds.add(v.id); Object.values(v).forEach(walk); } };
  try { walk(readJson(path.join(SEED, f))); } catch { /* A broken seed is not ours to fix. */ }
}
const touchedIdeaFiles = new Set();
for (const { agent, data } of sources) {
  for (const [target, edits] of Object.entries(data.laterCourses ?? {})) {
    if (target.startsWith('_') || !edits || typeof edits !== 'object') continue;
    const id = target.startsWith('alias:') ? aliasOf.get(target.slice(6)) : target;
    const hit = id ? liveIdeas.get(id) : undefined;
    if (!hit) { notes.push(`${agent} laterCourses: no live idea for ${target}`); continue; }
    if (ownerRunning(hit.course)) { notes.push(`${agent} laterCourses ${target}: waits for the owner of ${hit.course}`); continue; }
    let list = [...(hit.idea.laterCourses ?? [])];
    for (const [from, to] of Object.entries(edits)) {
      if (from === '+') { for (const add of [].concat(to)) if (!list.includes(add)) list.push(add); continue; }
      list = list.flatMap((entry) => (entry === from ? (to ? [to] : []) : [entry]));
    }
    list = [...new Set(list)];
    if (JSON.stringify(list) !== JSON.stringify(hit.idea.laterCourses ?? [])) { hit.idea.laterCourses = list; touchedIdeaFiles.add(hit.course); }
  }
}
// laterCoursesMap: one entry re-pointed (or dropped with null) in every live ideas file; an idea's own course is never
// a later course of itself, so a mapped entry into the idea's course is dropped too.
for (const { data } of sources) {
  // A source's lessonMoves re-point laterCourses entries too.
  const map = [...Object.entries(data.laterCoursesMap ?? {}), ...Object.entries(data.lessonMoves ?? {})].filter(([from]) => !from.startsWith('_'));
  if (!map.length) continue;
  for (const [id, { course, idea }] of liveIdeas) {
    if (!Array.isArray(idea.laterCourses) || ownerRunning(course)) continue;
    const next = [...new Set(idea.laterCourses.flatMap((entry) => {
      const hit = map.find(([from]) => from === entry);
      if (!hit) return [entry];
      return hit[1] && hit[1].split('/')[0] !== id.split('/')[0] ? [hit[1]] : [];
    }))];
    if (JSON.stringify(next) !== JSON.stringify(idea.laterCourses)) { idea.laterCourses = next; touchedIdeaFiles.add(course); }
  }
}
// Report laterCourses entries that still point into an archived course.
for (const [id, { idea }] of liveIdeas) for (const entry of idea.laterCourses ?? []) {
  const target = entry.startsWith('project:') ? null : entry.split('/')[0];
  if (target && archive.courses[target]) notes.push(`key ideas ${id}: laterCourses ${entry} points into archived ${target}`);
}
for (const course of touchedIdeaFiles) save(path.join(IDEAS, `${course}.json`), JSON.stringify(ideaFiles.get(course), null, 2) + '\n');

// ---- projects: renames and requested keyIdeas ----
const renames = new Map();
for (const { data } of sources) for (const key of ['ideaRenames', 'ideaMoves']) for (const [from, to] of Object.entries(data[key] ?? {})) if (typeof to === 'string') renames.set(from, to);
const projects = new Map();
for (const name of fs.existsSync(PROJECTS) ? fs.readdirSync(PROJECTS) : []) {
  const file = path.join(PROJECTS, name, 'project.json');
  if (fs.existsSync(file)) projects.set(name, { file, data: readJson(file), before: fs.readFileSync(file, 'utf8') });
}
const resolves = (id) => liveIdeas.has(id) || aliasOf.has(id) || seedIds.has(id);
for (const { agent, data } of sources) {
  for (const [key, ideas] of Object.entries(data.projectKeyIdeas ?? {})) {
    if (key.startsWith('_') || !Array.isArray(ideas)) continue;
    const [projectId, stepId] = key.split('/');
    const step = projects.get(projectId)?.data.steps?.find((s) => s.id === stepId);
    if (!step) { notes.push(`${agent} projectKeyIdeas: no step ${key}`); continue; }
    for (const idea of ideas) {
      if (!resolves(idea)) { notes.push(`${agent} projectKeyIdeas ${key}: ${idea} is not a known idea; skipped`); continue; }
      step.keyIdeas ??= [];
      if (!step.keyIdeas.includes(idea)) step.keyIdeas.push(idea);
    }
  }
}
// projectLessons: lesson links appended to a step's `lessons` ("<project>/<step>": ["/lesson/c/m/l"]).
for (const { agent, data } of sources) {
  for (const [key, links] of Object.entries(data.projectLessons ?? {})) {
    if (key.startsWith('_') || !Array.isArray(links)) continue;
    const [projectId, stepId] = key.split('/');
    const step = projects.get(projectId)?.data.steps?.find((s) => s.id === stepId);
    if (!step) { notes.push(`${agent} projectLessons: no step ${key}`); continue; }
    for (const link of links) {
      if (!lessonOrder.has(link.replace(/^\/lesson\//, ''))) { notes.push(`${agent} projectLessons ${key}: ${link} is not a lesson; skipped`); continue; }
      step.lessons ??= [];
      if (!step.lessons.includes(link)) step.lessons.push(link);
    }
  }
}
for (const [name, project] of projects) {
  if (ownerRunning(`project:${name}`)) { notes.push(`project ${name}: not written (owner ${ownerOf(`project:${name}`)} unfinished)`); continue; }
  for (const step of project.data.steps ?? []) {
    if (!Array.isArray(step.keyIdeas)) continue;
    const next = [...new Set(step.keyIdeas.map((id) => renames.get(id) ?? id))];
    step.keyIdeas = next;
    for (const id of next) if (!resolves(id)) notes.push(`project ${name} step ${step.id}: keyIdea ${id} is not a live idea, alias or seed`);
  }
  save(project.file, formatJson(project.data));
}

// ---- Report references to renamed ideas outside the projects ----
const scan = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!['_seed', 'node_modules'].includes(e.name)) walk(p); } else if (/\.(mjs|json)$/.test(e.name)) scan.push(p); } };
walk(SRC); walk(path.join(REPO, 'content', 'mocks'));
for (const file of scan) {
  const text = fs.readFileSync(file, 'utf8');
  for (const [from, to] of renames) if (new RegExp(`['"\`]${from.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}['"\`]`).test(text)) notes.push(`${path.relative(REPO, file).replace(/\\/g, '/')}: still names renamed idea ${from} (→ ${to})`);
}

// ---- Report ----
console.log(`Sources merged (${sources.length}): ${sources.map((s) => s.agent).join(', ')}`);
if (dropped.length) console.log(`Dropped ${dropped.length} stale lesson goal(s):\n  ${dropped.join('\n  ')}`);
if (keptRunning.length) console.log(`Kept ${keptRunning.length} goal(s) for lessons not in the build, owner unfinished:\n  ${keptRunning.join('\n  ')}`);
console.log(`course-meta: ${courseIds.length} courses, ${lessonKeys.length} lesson goals. archive: ${Object.keys(archive.courses).length} courses.`);
for (const line of notes) console.log(`note: ${line}`);
console.log('\nOpen requests (free text, for the lead):');
for (const { agent, data } of sources) {
  if (typeof data.paths === 'string' && data.paths.trim()) console.log(`- ${agent} paths: ${data.paths.trim()}`);
  const req = data.requests;
  if (Array.isArray(req)) for (const r of req) console.log(`- ${agent} request: ${r}`);
  else if (req && typeof req === 'object') for (const [k, r] of Object.entries(req)) console.log(`- ${agent} request (${k}): ${r}`);
}
console.log(`\n${WRITE ? 'Wrote' : 'Would change'} ${changes.length} file(s)${changes.length ? `: ${changes.join(', ')}` : ''}${WRITE ? '' : ' (dry run; pass --write)'}.`);

// ---- --stale ----
if (args.includes('--stale')) {
  const importsOf = (file) => [...fs.readFileSync(file, 'utf8').matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)|import\s+['"](\.[^'"]+)['"]/g)]
    .map((m) => path.resolve(path.dirname(file), m[1] ?? m[2] ?? m[3]));
  const closure = (entry) => { const seen = new Set(), stack = [entry]; while (stack.length) { const f = stack.pop(); if (seen.has(f) || !fs.existsSync(f)) continue; seen.add(f); if (/\.m?js$/.test(f)) stack.push(...importsOf(f)); } return [...seen]; };
  const generator = path.join(REPO, 'tools', 'generate.mjs');
  console.log('\nStale builds (older than a source the spec imports, or than tools/generate.mjs):');
  const ids = [];
  for (const f of courseFiles) {
    const id = f.replace(/^\d+-/, '').replace(/\.course\.mjs$/, '');
    const build = path.join(BUILD, `${id}.json`);
    const bt = fs.existsSync(build) ? fs.statSync(build).mtimeMs : 0;
    const newer = [...closure(path.join(SRC, f)), generator].filter((d) => fs.statSync(d).mtimeMs > bt).map((d) => path.relative(REPO, d).replace(/\\/g, '/'));
    if (!newer.length) continue;
    const running = ownerRunning(id);
    if (!running) ids.push(id);
    console.log(`  ${f.slice(0, 2)} ${id}${running ? ` (owner ${ownerOf(id)} unfinished)` : ''}: ${newer.slice(0, 3).join(', ')}${newer.length > 3 ? ` +${newer.length - 3}` : ''}`);
  }
  console.log(`To regenerate (not owned by an unfinished agent): ${ids.join(' ') || 'none'}`);
}
