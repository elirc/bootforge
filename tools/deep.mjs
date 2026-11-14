// "Go deeper" explanations: optional in-depth notes a learner opens with a button under the lesson text.
// One file per course: content/deep/<courseId>.json
//   { "course": "<id>", "lessons": { "<moduleId>/<lessonId>": { "markdown": "..." } } }
// The server attaches the markdown to the lesson payload as `deep`; nothing here needs a regenerate.
//
//   node tools/deep.mjs --check [--course <id>]   validate files against content/build (errors exit 1)
//   node tools/deep.mjs --coverage                 core lessons per course with and without a deep dive
import fs from 'node:fs';
import path from 'node:path';
import { assignTiers } from '../server/tiers-core.mjs';

const ROOT = path.resolve(process.argv[1], '../..');
const DEEP = path.join(ROOT, 'content/deep');
const BUILD = path.join(ROOT, 'content/build');
export const DEEP_MIN_WORDS = 200;
export const DEEP_MAX_WORDS = 1000;

const words = (s) => (s.replace(/```[\s\S]*?```/g, ' ').match(/[A-Za-z0-9'’-]+/g) ?? []).length;

/** Problems for one deep file (array of strings; empty = valid). */
export function deepErrors(file, course) {
  const errors = [];
  if (file.course !== course.id) errors.push(`course must be "${course.id}"`);
  const lessons = new Map();
  for (const m of course.modules) for (const l of m.lessons) lessons.set(`${m.id}/${l.id}`, l);
  for (const [key, entry] of Object.entries(file.lessons ?? {})) {
    const where = `${course.id}/${key}`;
    if (!lessons.has(key)) { errors.push(`${where}: no such lesson`); continue; }
    const md = entry?.markdown;
    if (typeof md !== 'string' || !md.trim()) { errors.push(`${where}: markdown missing`); continue; }
    const n = words(md);
    if (n < DEEP_MIN_WORDS || n > DEEP_MAX_WORDS) errors.push(`${where}: ${n} words (want ${DEEP_MIN_WORDS}–${DEEP_MAX_WORDS})`);
    if ((md.match(/```/g) ?? []).length % 2) errors.push(`${where}: unbalanced code fence`);
    if (/~~~viz/.test(md)) errors.push(`${where}: viz fences are not allowed in deep dives`);
    if (/^#{1,2}\s/m.test(md)) errors.push(`${where}: use ### or deeper headings (it renders inside the lesson)`);
    // URLs inside code (a webhook target, a fetch call) are fine; prose must not link out.
    const prose = md.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
    if (/https?:\/\//.test(prose)) errors.push(`${where}: no external links in prose (URLs inside code are fine)`);
  }
  return errors;
}

function loadCourses(only) {
  const out = [];
  for (const f of fs.readdirSync(BUILD).filter((f) => f.endsWith('.json')).sort()) {
    const c = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
    if (only && c.id !== only) continue;
    assignTiers(c);
    out.push(c);
  }
  return out;
}

if (import.meta.url === new URL(`file:///${path.resolve(process.argv[1]).replace(/\\/g, '/')}`).href) {
  const args = process.argv.slice(2);
  const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
  const archived = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/archive.json'), 'utf8')).courses ?? {}));
  let bad = 0;
  for (const course of loadCourses(only)) {
    if (archived.has(course.id)) continue;
    const file = path.join(DEEP, `${course.id}.json`);
    const coreLessons = course.modules.flatMap((m) => m.lessons.filter((l) => l.exercises.some((e) => e.tier === 'core')).map((l) => `${m.id}/${l.id}`));
    if (!fs.existsSync(file)) { if (args.includes('--coverage')) console.log(`${course.id}: 0/${coreLessons.length}`); continue; }
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(`${course.id}: invalid JSON: ${e.message}`); bad++; continue; }
    const errors = deepErrors(data, course);
    const missing = coreLessons.filter((k) => !data.lessons?.[k]);
    if (args.includes('--coverage')) console.log(`${course.id}: ${coreLessons.length - missing.length}/${coreLessons.length}${missing.length ? ` missing ${missing.join(', ')}` : ''}`);
    for (const e of errors) console.log(e);
    bad += errors.length;
  }
  if (args.includes('--check')) {
    console.log(bad ? `\n${bad} problem(s).` : '\nDeep dives valid. ✓');
    process.exit(bad ? 1 : 0);
  }
}
