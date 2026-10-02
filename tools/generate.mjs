// Compiles content/src/*.course.mjs specs into content/build/<courseId>.json.
// - Expands exercise slugs to full path ids
// - Fills `expected: AUTO` output exercises by actually running the code
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { AUTO } from '../content/src/_lib.mjs';
import { runSnippet, normalizeOutput } from '../server/grade-core.mjs';

const SRC = path.resolve('content/src');
const OUT = path.resolve('content/build');
const only = process.argv.includes('--course')
  ? process.argv[process.argv.indexOf('--course') + 1]
  : null;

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
  const spec = (await import(url.pathToFileURL(path.join(SRC, f)).href)).default;
  if (only && spec.id !== only) continue;

  const ids = new Set();
  const autos = [];
  for (const m of spec.modules) {
    for (const l of m.lessons) {
      for (const ex of l.exercises) {
        ex.id = `${spec.id}/${m.id}/${l.id}/${ex.id}`;
        if (ids.has(ex.id)) {
          failures.push(`duplicate id ${ex.id}`);
        }
        ids.add(ex.id);
        totalEx++;
        if (ex.type === 'output' && ex.expected === AUTO) autos.push(ex);
      }
    }
  }

  if (autos.length) {
    process.stdout.write(`  running ${autos.length} AUTO output snippets for ${spec.id}...\n`);
    await pool(autos, 8, async (ex) => {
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

  const outFile = path.join(OUT, `${spec.id}.json`);
  fs.writeFileSync(outFile, JSON.stringify(spec, null, 1));
  const count = [...ids].length;
  console.log(`built ${spec.id}: ${spec.modules.length} modules, ${count} exercises`);
}

console.log(`\nTotal: ${totalEx} exercises (${autoFilled} AUTO outputs captured)`);
if (failures.length) {
  console.error(`\n${failures.length} FAILURES:`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
