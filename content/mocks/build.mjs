// Builds the mock-interview case files used by /mock (server/mock.ts):
//   node content/mocks/build.mjs            -> content/mocks/framework.json + content/mocks/cases/<id>.json
//   node content/mocks/build.mjs --check    -> validate only, write nothing
//   node content/mocks/build.mjs --check --only billing,orders   -> validate just those sources (add --print to dump the built JSON)
//
// Each case is authored in content/mocks/src/<id>.mjs (clarifying Q&A, follow-ups, redirects, the contrasting mid
// answer, diagram hints, key ideas). A case with `source: { module, answerLesson, written }` pulls the fields that
// already exist in course 62 (design-mock-loops, the Case Library) from its build:
//   - from the lesson text: the prompt (`## The prompt`, the **Interviewer:** quote) and the numbers (first paragraph
//     under `### Numbers ...`, raw inputs only);
//   - from the written mock's explanation (the reveal, c16a's C-05 move): hidden requirements (`#### Hidden
//     requirements ...`, same order as `hidden` in the source), the mid/senior table (`#### Mid vs senior`) and the
//     common mistakes (`#### Common mistakes`); the lesson text is the fallback for older builds;
//   - from the written mock: the model answer (`Title: text` lines) and the Mid/Senior rubric.
// A case without `source` (the mid-level API rounds) authors prompt, hidden[].text, numbers, modelAnswer, rubric,
// midSenior and mistakes directly and names its study lesson in `lesson: { course, module, lesson }`.
// When a source section is gone, the value already in the case JSON is kept, so a rebuild never silently drops
// content. Authored values always win. Every key idea id (keyIdeas, follow-up/delta/rubric `idea`) must exist in a
// live content/key-ideas file or a seed (ids or aliases).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateCase, validateFramework } from '../../server/mock-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const check = process.argv.includes('--check');
const CASE_DIR = path.join(here, 'cases');
const COURSE = 'design-mock-loops';

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);
const course = readJson(path.join(root, `content/build/${COURSE}.json`));

/**
 * Every key idea id and alias in the live files, plus the seeds of courses that have no live file yet (the same rule
 * as `tools/key-ideas.mjs --audit`: once a course goes live, its seed no longer counts).
 */
function knownIdeas() {
  const dir = path.join(root, 'content/key-ideas');
  const ids = new Set();
  const live = new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json') && !x.startsWith('_')) : []);
  for (const d of [dir, path.join(dir, '_seed')]) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
      if (d !== dir && live.has(f)) continue;
      const data = readJson(path.join(d, f));
      for (const ideas of Object.values(data?.modules ?? {})) for (const i of ideas ?? []) for (const id of [i?.id, ...(i?.aliases ?? [])]) if (typeof id === 'string') ids.add(id);
    }
  }
  return ids;
}

/** The markdown block under a heading (up to the next heading of the same or higher level). */
function section(md, heading) {
  if (!md) return null;
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return null;
  const level = /^#+/.exec(lines[start])[0].length;
  const end = lines.findIndex((l, i) => i > start && /^#+ /.test(l) && /^#+/.exec(l)[0].length <= level);
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}
const bullets = (block) => (block ?? '').split('\n').filter((l) => /^- /.test(l)).map((l) => plain(l.slice(2)));
const plain = (s) => s.replace(/\*\*/g, '').replace(/\\`/g, '`').trim();
const firstOf = (texts, heading) => texts.map((md) => section(md, heading)).find((block) => block) ?? null;

function extract(src) {
  if (!src) return {};
  const mod = course?.modules.find((m) => m.id === src.module);
  const answer = mod?.lessons.find((l) => l.id === src.answerLesson);
  if (!answer) return {};
  const written = answer.exercises.find((e) => e.id.endsWith('/' + src.written));
  const md = answer.explanation;
  // The reveal sections live in the written mock's explanation; older builds kept them in the lesson text.
  const reveal = [written?.explanation, md].filter(Boolean);
  const out = {};
  const promptBlock = section(md, /^## The prompt/);
  const quote = promptBlock && /\*\*Interviewer:\*\*\s*"([\s\S]+?)"\s*$/m.exec(promptBlock.split('\n\n')[0]);
  if (quote) out.prompt = plain(quote[1]);
  const hidden = bullets(firstOf(reveal, /^#{3,4} Hidden requirements/));
  if (hidden.length) out.hiddenText = hidden;
  const numbers = section(md, /^### Numbers/);
  if (numbers) out.numbers = plain(numbers.split('\n\n')[0]);
  const mistakes = bullets(firstOf(reveal, /^#{3,4} Common mistakes/));
  if (mistakes.length) out.mistakes = mistakes;
  const table = firstOf(reveal, /^#{3,4} Mid vs senior/);
  if (table) {
    const rows = table.split('\n').filter((l) => /^\|/.test(l)).slice(2)
      .map((l) => l.split('|').slice(1, -1).map((c) => plain(c).replace(/^"|"$/g, '')));
    if (rows.length) out.midSenior = rows.map(([mid, senior]) => ({ mid, senior }));
  }
  if (written) {
    out.modelAnswer = written.solution.split('\n').filter(Boolean).map((line) => {
      const m = /^([A-Z][A-Za-z ,'/-]{2,40}):\s+(.+)$/.exec(line);
      return m ? { title: m[1], text: m[2].charAt(0).toUpperCase() + m[2].slice(1) } : { title: '', text: line };
    });
    out.rubric = written.rubric.map((r) => {
      const senior = /^Senior bar:/.test(r.label);
      return { id: r.id, level: senior ? 'senior' : 'mid', label: r.label.replace(/^(Mid|Senior) bar:\s*/, '') };
    });
    out.sourceExercise = written.id;
  }
  return out;
}

function buildCase(src, previous, problems) {
  const got = extract(src.source);
  const pick = (key) => src[key] ?? got[key] ?? previous?.[key];
  const hiddenText = got.hiddenText ?? previous?.hidden?.map((h) => h.text) ?? [];
  if (src.source && got.hiddenText && got.hiddenText.length !== src.hidden.length)
    problems.push(`${src.id}: the lesson reveals ${got.hiddenText.length} hidden requirements, the source lists ${src.hidden.length}`);
  const hidden = src.hidden.map((h, i) => ({ id: h.id, text: h.text ?? hiddenText[i] }));
  const numbers = pick('numbers');
  const clarify = src.clarify.map((q) => ({ ...q, a: q.a ?? (q.numbers ? numbers : undefined) }));
  const source = src.source
    ? { course: COURSE, module: src.source.module, lesson: src.source.answerLesson, exercise: got.sourceExercise ?? previous?.source?.exercise }
    : src.lesson;
  // `rubricIdeas: { <rubric id>: <idea id> }` tags extracted rubric items (a ticked item credits its idea).
  const rubric = (pick('rubric') ?? []).map((r) => (src.rubricIdeas?.[r.id] ? { ...r, idea: src.rubricIdeas[r.id] } : r));
  for (const id of Object.keys(src.rubricIdeas ?? {})) if (!rubric.some((r) => r.id === id)) problems.push(`${src.id}: rubricIdeas names unknown rubric item ${id}`);
  return {
    id: src.id, order: src.order, title: src.title, summary: src.summary,
    ...(src.level ? { level: src.level } : {}), ...(src.minutes ? { minutes: src.minutes } : {}),
    source,
    prompt: pick('prompt'),
    hidden, numbers, clarify,
    followUps: src.followUps, redirects: src.redirects,
    modelAnswer: pick('modelAnswer'), rubric,
    midSenior: pick('midSenior') ?? [], mistakes: pick('mistakes') ?? [],
    contrast: src.contrast, diagramChecks: src.diagramChecks ?? [],
    ...(src.keyIdeas ? { keyIdeas: src.keyIdeas } : {}),
  };
}

function ideaProblems(c, known) {
  const refs = [...(c.keyIdeas ?? []).map((id) => ['keyIdeas', id]),
    ...c.followUps.filter((f) => f.idea).map((f) => [`follow-up ${f.id}`, f.idea]),
    ...(c.contrast?.deltas ?? []).filter((d) => d.idea).map((d) => [`delta ${d.id}`, d.idea]),
    ...c.rubric.filter((r) => r.idea).map((r) => [`rubric item ${r.id}`, r.idea])];
  const out = refs.filter(([, id]) => !known.has(id)).map(([where, id]) => `${where}: unknown key idea ${id}`);
  const keyed = new Set(c.keyIdeas ?? []);
  for (const [where, id] of refs.slice((c.keyIdeas ?? []).length)) if (keyed.size && !keyed.has(id)) out.push(`${where}: idea ${id} is not in keyIdeas`);
  if (!c.source?.course || !c.source?.module || !c.source?.lesson) out.push('needs a study lesson (source, or lesson: { course, module, lesson })');
  return out;
}

const srcDir = path.join(here, 'src');
const frameworkSrc = (await import(pathToFileURL(path.join(srcDir, 'framework.mjs')).href)).default;
const problems = validateFramework(frameworkSrc).map((p) => `framework: ${p}`);
const known = knownIdeas();
const cases = [];
// `--only a,b` builds just those source files (with --check: validate a case while others are being written).
const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? new Set(process.argv[onlyArg + 1].split(',')) : null;
if (only && !check) { console.error('[mocks] --only needs --check (a partial build would not write every case)'); process.exit(1); }
for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith('.mjs') && f !== 'framework.mjs' && !f.startsWith('_') && (!only || only.has(f.replace(/\.mjs$/, '')))).sort()) {
  const src = (await import(pathToFileURL(path.join(srcDir, file)).href)).default;
  const out = buildCase(src, readJson(path.join(CASE_DIR, `${src.id}.json`)), problems);
  for (const p of [...validateCase(out, frameworkSrc), ...ideaProblems(out, known)]) problems.push(`${src.id}: ${p}`);
  cases.push(out);
}
const orders = cases.map((c) => c.order);
if (new Set(orders).size !== orders.length) problems.push('case order numbers must be unique');
if (!course) console.warn(`[mocks] content/build/${COURSE}.json not found; kept existing extracted fields`);
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`[mocks] ${problems.length} problem(s); nothing written.`);
  process.exit(1);
}
if (check && process.argv.includes('--print')) for (const c of cases) console.log(JSON.stringify(c, null, 2));
if (!check) {
  fs.mkdirSync(CASE_DIR, { recursive: true });
  fs.writeFileSync(path.join(here, 'framework.json'), JSON.stringify(frameworkSrc, null, 2) + '\n');
  for (const c of cases) fs.writeFileSync(path.join(CASE_DIR, `${c.id}.json`), JSON.stringify(c, null, 2) + '\n');
}
console.log(`[mocks] ${cases.length} cases valid${check ? '' : ', written to content/mocks/cases'}.`);
