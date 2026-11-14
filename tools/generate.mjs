// Compiles content/src/*.course.mjs specs into content/build/<courseId>.json.
// - Expands exercise slugs to full path ids
// - Fills `expected: AUTO` output exercises by actually running the code
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { AUTO, EXERCISE_FORMATS, IDEA_ID } from '../content/src/_lib.mjs';
import { runSnippet, normalizeOutput } from '../server/grade-core.mjs';
import { INTERACTIVE_TYPES } from '../server/interactive-core.mjs';

const SRC = path.resolve('content/src');
const OUT = path.resolve('content/build');
const only = process.argv.includes('--course')
  ? process.argv[process.argv.indexOf('--course') + 1]
  : null;
const concurrency = process.argv.includes('--concurrency')
  ? Number(process.argv[process.argv.indexOf('--concurrency') + 1])
  : 8;
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 32)
  throw new Error('--concurrency must be an integer from 1 to 32');

fs.mkdirSync(OUT, { recursive: true });

const files = fs
  .readdirSync(SRC)
  .filter((f) => f.endsWith('.course.mjs'))
  .sort();

let totalEx = 0;
let autoFilled = 0;
const failures = [];

// simple promise pool
async function pool(items, limit, worker) {
  const queue = [...items.entries()];
  const runners = Array.from({ length: limit }, async () => {
    while (queue.length) {
      const [i, item] = queue.shift();
      await worker(item, i);
    }
  });
  await Promise.all(runners);
}

for (const f of files) {
  // With --course, skip other specs before importing them, so one course's half-edited
  // file cannot break another course's build.
  if (only && !f.endsWith(`-${only}.course.mjs`)) continue;
  const spec = (await import(url.pathToFileURL(path.join(SRC, f)).href)).default;
  if (only && spec.id !== only) continue;

  const failuresBefore = failures.length;
  const ids = new Set();
  const autos = [];
  for (const m of spec.modules) {
    for (const l of m.lessons) {
      for (const ex of l.exercises) {
        ex.id = `${spec.id}/${m.id}/${l.id}/${ex.id}`;
        // Every exercise carries its module skill first; explicit concept skill ids
        // (see CONTENT_GUIDE "Concept skills") connect related exercises across courses.
        ex.skills = [...new Set([`${spec.id}/${m.id}`, ...(ex.skills ?? [])])];
        if (!['code', 'quiz', 'output', 'written', ...INTERACTIVE_TYPES].includes(ex.type))
          failures.push(`unknown exercise type ${ex.type}: ${ex.id}`);
        if (ex.format !== undefined && !EXERCISE_FORMATS.includes(ex.format))
          failures.push(`unknown exercise format ${ex.format}: ${ex.id}`);
        // `retrieves` (retrieve() in _lib.mjs) names a key idea; tools/validate.mjs checks that it exists and is earlier.
        if (ex.retrieves !== undefined && (typeof ex.retrieves !== 'string' || !IDEA_ID.test(ex.retrieves)))
          failures.push(`retrieves must be a key idea id (course/module/slug): ${ex.id}`);
        if (ex.type === 'written' && (!ex.solution || !ex.rubric?.length))
          failures.push(`written exercise needs a model answer and rubric: ${ex.id}`);
        // Keep rubric, format, skills, reviewOf, and test input metadata in JSON.
        if (ids.has(ex.id)) {
          failures.push(`duplicate id ${ex.id}`);
        }
        ids.add(ex.id);
        totalEx++;
        if (ex.type === 'output' && ex.expected === AUTO) autos.push(ex);
        else if (ex.type === 'output' && !String(ex.expected ?? '').trim()) failures.push(`output exercise has empty expected: ${ex.id}`);
      }
    }
  }

  if (autos.length) {
    process.stdout.write(`  running ${autos.length} AUTO output snippets for ${spec.id}...\n`);
    await pool(autos, concurrency, async (ex) => {
      const r = await runSnippet(ex.code, ex.language ?? 'js');
      if (r.timedOut || r.stderr) {
        failures.push(`AUTO output failed for ${ex.id}: ${(r.stderr || 'timeout').slice(0, 200)}`);
        ex.expected = '';
      } else {
        ex.expected = normalizeOutput(r.stdout);
        if (!ex.expected) failures.push(`AUTO output empty for ${ex.id} — snippet prints nothing`);
        autoFilled++;
      }
      delete ex.language; // output exercises store expected only; language was for the runner
    });
  } else {
    for (const m of spec.modules)
      for (const l of m.lessons)
        for (const ex of l.exercises) if (ex.type === 'output') delete ex.language;
  }

  // Write to a temp file and rename only when this course built cleanly, so a failed build
  // never replaces (or half-writes) the last good JSON.
  const outFile = path.join(OUT, `${spec.id}.json`);
  const tmpFile = `${outFile}.${process.pid}.tmp`;
  const count = [...ids].length;
  if (failures.length > failuresBefore) {
    console.error(`NOT written ${spec.id}: ${failures.length - failuresBefore} failure(s); kept the previous build`);
    continue;
  }
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(spec, null, 1));
    fs.renameSync(tmpFile, outFile);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
  console.log(`built ${spec.id}: ${spec.modules.length} modules, ${count} exercises`);
}

console.log(`\nTotal: ${totalEx} exercises (${autoFilled} AUTO outputs captured)`);
if (failures.length) {
  console.error(`\n${failures.length} FAILURES:`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
