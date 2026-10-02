// Validates content/build/*.json:
// - schema sanity (ids unique, required fields, quiz answer in range)
// - EVERY code exercise's reference solution is run against its own tests
// - every output exercise's `expected` matches nothing-empty
// Usage: node tools/validate.mjs [--course <id>] [--skip-run]
import fs from 'node:fs';
import path from 'node:path';
import { gradeCode } from '../server/grade-core.mjs';

const BUILD = path.resolve('content/build');
const args = process.argv.slice(2);
const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
const skipRun = args.includes('--skip-run');

const files = fs
  .readdirSync(BUILD)
  .filter((f) => f.endsWith('.json'))
  .filter((f) => !only || f === `${only}.json`)
  .sort();

const errors = [];
const allIds = new Set();
const codeExercises = [];
let total = 0;

for (const f of files) {
  const course = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
  for (const key of ['id', 'title', 'description', 'modules'])
    if (!course[key]) errors.push(`${f}: course missing ${key}`);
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
        } else {
          errors.push(`${ex.id}: unknown type ${ex.type}`);
        }
      }
    }
  }
}

console.log(`Schema pass: ${files.length} courses, ${total} exercises, ${errors.length} schema errors`);

if (!skipRun && codeExercises.length) {
  console.log(`Running ${codeExercises.length} reference solutions against their tests...`);
  let done = 0;
  const queue = [...codeExercises];
  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const ex = queue.shift();
      try {
        const { pass, results } = await gradeCode(ex.solution, ex.language, ex.tests);
        if (!pass) {
          const failed = results.filter((r) => !r.pass);
          errors.push(
            `${ex.id}: SOLUTION FAILS — ${failed.map((r) => `${r.name}: ${r.message ?? ''}`).join(' | ').slice(0, 300)}`
          );
        }
      } catch (err) {
        errors.push(`${ex.id}: grader crashed — ${String(err).slice(0, 200)}`);
      }
      done++;
      if (done % 100 === 0) console.log(`  ${done}/${codeExercises.length}`);
    }
  });
  await Promise.all(workers);
}

if (errors.length) {
  console.error(`\n${errors.length} ERRORS:`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('\nAll content valid. ✓');
