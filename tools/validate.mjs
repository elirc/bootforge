// Validates content/build/*.json:
// - schema sanity (ids unique, required fields, quiz answer in range)
// - EVERY code exercise's reference solution is run against its own tests
// - every output exercise's `expected` matches nothing-empty
// - interactive formats (parsons, fill, spot, match, flashcard, steps) pass their own reference answer
// Usage: node tools/validate.mjs [--course <id>] [--skip-run] [--concurrency <n>]
import fs from 'node:fs';
import path from 'node:path';
import { gradeCode } from '../server/grade-core.mjs';
import { EXERCISE_FORMATS } from '../content/src/_lib.mjs';
import { INTERACTIVE_TYPES, interactiveErrors } from '../server/interactive-core.mjs';

const BUILD = path.resolve('content/build');
const args = process.argv.slice(2);
const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
const skipRun = args.includes('--skip-run');
const workerCount = args.includes('--concurrency') ? Math.max(1, Number(args[args.indexOf('--concurrency') + 1]) || 8) : 8;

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
let total = 0;
if (!files.length) errors.push(`no built courses matched${only ? ` ${only}` : ''}`);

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
        if (ex.format !== undefined && !EXERCISE_FORMATS.includes(ex.format))
          errors.push(`${ex.id}: unknown format ${ex.format}`);
        if (ex.skills !== undefined && (!Array.isArray(ex.skills) || !ex.skills.length || ex.skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(ex.skills).size !== ex.skills.length))
          errors.push(`${ex.id}: skills must be unique stable ids`);
        if (ex.reviewOf !== undefined) reviewReferences.push([ex.id, ex.reviewOf]);
        if (ex.difficulty === 3) challengeIds.push(ex.id);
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

console.log(`Schema pass: ${files.length} courses, ${total} exercises, ${errors.length} schema errors`);

if (!skipRun && codeExercises.length) {
  console.log(`Running ${codeExercises.length} reference solutions against their tests...`);
  let done = 0;
  const queue = [...codeExercises];
  const workers = Array.from({ length: workerCount }, async () => {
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
        // Every starter must leave real work: it may not already pass the tests.
        if (ex.starter?.trim()) {
          const starterResult = await gradeCode(ex.starter, ex.language, ex.tests);
          if (starterResult.pass) errors.push(`${ex.id}: starter already passes all tests`);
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
