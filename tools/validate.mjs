// Validates content/build/*.json:
// - schema sanity (ids unique, required fields, quiz answer in range)
// - EVERY code exercise's reference solution is run against its own tests
// - every output exercise's `expected` matches nothing-empty
// - interactive formats (parsons, fill, spot, match, flashcard, steps) pass their own reference answer
// - tiers (server/tiers-core.mjs), and answer-length tells in quizzes and checkpoints (tools/tells.mjs)
// - ts/tsx reference solutions type-check strictly unless opted out (content/typecheck-optout.json)
// - code exercises: forbid/structure/env/suite declarations, reference solutions obey their forbid rules,
//   refactor starters pass the tests; warnings for ts prompts that forbid casts without `forbid`, "do not mutate"
//   prompts whose tests never check the input, and two-option worked-example checkpoints
// Usage: node tools/validate.mjs [--course <id>] [--skip-run] [--concurrency <n>] [--write-typecheck-optout] [--strict-tells]
//        [--mutate]  with --course: also run the mutation smoke test (tools/mutate.mjs); survivors become warnings
//        [--strict-ideas]  a course without content/key-ideas/<id>.json is an error (default: a warning)
// - key ideas (server/ideas-core.mjs ideaErrors, k1): the course's ideas file when it exists (errors fail the run),
//   and every exercise's `retrieves` must name a key idea taught earlier (live files or seeds)
import fs from 'node:fs';
import path from 'node:path';
import { gradeCode, typecheckEnabled, stopTypechecker, sourceRuleErrors, TYPECHECK_OPTOUT_FILE } from '../server/grade-core.mjs';
import { EXERCISE_FORMATS } from '../content/src/_lib.mjs';
import { INTERACTIVE_TYPES, interactiveErrors } from '../server/interactive-core.mjs';
import { assignTiers, tierErrors } from '../server/tiers-core.mjs';
import { tellProblems, twoOptionCheckpoints, NO_MUTATE_PROMPT } from './tells.mjs';

/** A ts/tsx prompt that rules out casts, `any` or `!` (then the exercise should declare `forbid`). */
const FORBID_PROMPT = /\b(?:no|without|never|don'?t|do not|avoid|must not|not allowed|forbid\w*|instead of)\b[^.\n]{0,50}?(?:\bcasts?\b|\bcasting\b|`as`|`as [A-Za-z]+`|\btype assertions?\b|`any`|\bexplicit any\b|\bany type\b|\btype any\b|\bnon-null assertions?\b|`!`)/i;
/** Test code that would notice an input being mutated: frozen inputs or a before/after comparison. */
const INPUT_GUARD = /Object\.freeze|\bdeepFreeze\b|\bfreeze\(|structuredClone|JSON\.parse\(\s*JSON\.stringify|\bsnapshot\b|\bbefore\b[\s\S]{0,200}deep(?:Strict)?Equal|\b(?:original|untouched|unchanged|copy)\b|notStrictEqual|assert\.notEqual\(\s*got\s*,/;

const BUILD = path.resolve('content/build');
const args = process.argv.slice(2);
const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
const skipRun = args.includes('--skip-run');
const workerCount = args.includes('--concurrency') ? Math.max(1, Number(args[args.indexOf('--concurrency') + 1]) || 8) : 8;
// Reference solutions that run correctly but fail strict type checking are written to
// content/typecheck-optout.json (graded without the check) instead of being reported as errors.
const writeOptOut = args.includes('--write-typecheck-optout');
const optOutIds = new Map();
const validatedCourses = [];
let typeChecked = 0;

const files = fs
  .readdirSync(BUILD)
  .filter((f) => f.endsWith('.json'))
  .filter((f) => !only || f === `${only}.json`)
  .sort();

const strictTells = args.includes('--strict-tells');
const CODE_LANGUAGES = ['js', 'ts', 'jsx', 'tsx'];
const errors = [];
const warnings = [];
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
  validatedCourses.push(course.id);
  // Tiers are assigned at load time by the server; validate exactly what it will serve.
  assignTiers(course);
  for (const problem of tierErrors(course)) errors.push(problem);
  // Answer-length tells in quizzes and worked-example checkpoints (tools/tells.mjs): picking the longest option,
  // or one of the two longest, must not beat chance by much. Warnings until the sweep is done; --strict-tells errors.
  for (const problem of tellProblems(course)) (strictTells ? errors : warnings).push(problem);
  // Two-option checkpoints are coin flips (review D R2): give them a third plausible option.
  const twoOption = twoOptionCheckpoints(course);
  if (twoOption.length) warnings.push(`${course.id}: ${twoOption.length} worked-example checkpoint${twoOption.length === 1 ? ' has' : 's have'} only 2 options (add a third): ${twoOption.slice(0, 8).join(', ')}${twoOption.length > 8 ? `, … ${twoOption.length - 8} more` : ''}`);
  const noMutateUnchecked = [];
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
          if (!ex.tests?.length && !ex.typeTests?.trim()) errors.push(`${ex.id}: missing tests (needs run-time tests or typeTests)`);
          if (!Array.isArray(ex.tests ?? [])) errors.push(`${ex.id}: tests must be an array`);
          if (!CODE_LANGUAGES.includes(ex.language)) errors.push(`${ex.id}: bad language`);
          if (ex.typeTests !== undefined && !['ts', 'tsx'].includes(ex.language)) errors.push(`${ex.id}: typeTests need language ts or tsx`);
          if (ex.typecheck !== undefined && typeof ex.typecheck !== 'boolean') errors.push(`${ex.id}: typecheck must be a boolean`);
          if (ex.typeTests !== undefined && ex.typecheck === false) errors.push(`${ex.id}: typeTests are graded by the type checker; remove typecheck: false`);
          if (ex.previewEntry !== undefined && !['jsx', 'tsx'].includes(ex.language)) errors.push(`${ex.id}: previewEntry needs language jsx or tsx`);
          for (const problem of sourceRuleErrors(ex)) errors.push(`${ex.id}: ${problem}`);
          if (ex.env !== undefined && ex.env !== 'dom') errors.push(`${ex.id}: unknown env ${ex.env} (only 'dom')`);
          if (ex.env === 'dom' && !['js', 'ts'].includes(ex.language)) errors.push(`${ex.id}: env 'dom' needs language js or ts (components use jsx/tsx)`);
          if (ex.html !== undefined && (ex.env !== 'dom' || typeof ex.html !== 'string')) errors.push(`${ex.id}: html is the fixture of an env 'dom' exercise`);
          if (ex.suite !== undefined && (typeof ex.suite?.subject !== 'string' || !/^[\w.-]+\.m?js$/.test(ex.suite.subject) || (ex.suite.files !== undefined && typeof ex.suite.files !== 'object')))
            errors.push(`${ex.id}: suite needs a subject file name (and optional files)`);
          if (ex.suite !== undefined && !(ex.tests ?? []).some((t) => /suite\.expectFail/.test(t.code))) errors.push(`${ex.id}: a test-writing exercise needs at least one buggy implementation`);
          if (ex.refactor && !ex.structure) errors.push(`${ex.id}: a refactor exercise needs structure rules`);
          // Prompts that forbid casts or `any` should say so to the grader too (forbid), or the rule is not enforced.
          if (['ts', 'tsx'].includes(ex.language) && !ex.forbid?.length && FORBID_PROMPT.test(String(ex.prompt ?? '')))
            warnings.push(`${ex.id}: the prompt forbids casts/any/non-null assertions but the exercise declares no forbid (add withRules(..., { forbid: [...] }))`);
          // "Do not mutate" promises need a test that would notice: frozen inputs or a before/after comparison.
          // Test-writing items (suite, or format 'test-writing' grading verify(candidate)) are exempt: there the prompt
          // states the candidate's contract for the learner's own tests, and the hidden candidates carry the variants.
          if (NO_MUTATE_PROMPT.test(String(ex.prompt ?? '')) && !ex.suite && ex.format !== 'test-writing' && !INPUT_GUARD.test((ex.tests ?? []).map((t) => t.code).join('\n')))
            noMutateUnchecked.push(ex.id);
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
  if (noMutateUnchecked.length)
    warnings.push(`${course.id}: ${noMutateUnchecked.length} code exercise${noMutateUnchecked.length === 1 ? ' says' : 's say'} "do not mutate / new array / input untouched" but no test freezes or re-checks the input: ${noMutateUnchecked.slice(0, 8).join(', ')}${noMutateUnchecked.length > 8 ? `, … ${noMutateUnchecked.length - 8} more` : ''}`);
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

// Key ideas (k1). With --course: that course's ideas file and its exercises' `retrieves`; without: every live file.
{
  const strictIdeas = args.includes('--strict-ideas');
  const { loadIdeaContext } = await import('./key-ideas.mjs');
  const { ideaErrors } = await import('../server/ideas-core.mjs');
  const ctx = loadIdeaContext();
  for (const problem of ctx.problems) if (!only || problem.startsWith(`key-ideas/${only}.json`)) errors.push(problem);
  for (const id of only ? [only] : validatedCourses) {
    const course = ctx.courses.find((c) => c.id === id);
    if (course && !course.archived && !ctx.liveFileCourses.has(id))
      (strictIdeas ? errors : warnings).push(`${id}: no key ideas file (content/key-ideas/${id}.json; seed in content/key-ideas/_seed/)`);
  }
  const result = ideaErrors(ctx.index, ctx.courses, { ...(only ? { courseId: only } : {}), foreignIds: ctx.foreignIds });
  for (const e of result.errors) errors.push(`key ideas: ${e}`);
  for (const w of result.warnings) warnings.push(`key ideas: ${w}`);
}

console.log(`Schema pass: ${files.length} courses, ${total} exercises, ${errors.length} schema errors`);

if (!skipRun && codeExercises.length) {
  console.log(`Running ${codeExercises.length} reference solutions against their tests...`);
  const started = performance.now();
  let done = 0;
  const queue = [...codeExercises];
  const workers = Array.from({ length: workerCount }, async () => {
    while (queue.length) {
      const ex = queue.shift();
      try {
        // Grade exactly as the server does; with --write-typecheck-optout, ignore the current opt-out list.
        const checked = typecheckEnabled(ex, { optOut: !writeOptOut });
        if (checked) typeChecked++;
        const { pass, results, typeResults = 0 } = await gradeCode(ex.solution, ex.language, ex.tests ?? [], { ...ex, typecheck: checked });
        if (!pass) {
          const typeFailed = results.slice(0, typeResults).filter((r) => !r.pass);
          const runFailed = results.slice(typeResults).filter((r) => !r.pass);
          if (results.some((r) => r.infra)) {
            errors.push(`${ex.id}: the type checker could not run; re-run the validator (this is not a verdict on the solution)`);
          } else if (writeOptOut && typeFailed.length && !runFailed.length && !ex.typeTests) {
            // Reference solution works but is not strict-clean: grade it without the type check.
            optOutIds.set(ex.id, typeFailed.map((r) => r.message ?? '').join(' | ').replace(/\s+/g, ' ').slice(0, 240));
          } else {
            const failed = [...typeFailed, ...runFailed];
            errors.push(
              `${ex.id}: SOLUTION FAILS${typeFailed.length ? ' (type check)' : ''} — ${failed.map((r) => `${r.name}: ${r.message ?? ''}`).join(' | ').slice(0, 300)}`
            );
          }
        }
        // Every starter must leave real work: it may not already pass the tests.
        // Starters are never required to type-check; run-time tests first, the type check only if those pass.
        if (ex.starter?.trim()) {
          const runtimeOnly = ex.tests?.length ? await gradeCode(ex.starter, ex.language, ex.tests, { ...ex, typecheck: false }) : null;
          let starterPasses = runtimeOnly ? runtimeOnly.pass : true;
          if (starterPasses && checked && !optOutIds.has(ex.id)) starterPasses = (await gradeCode(ex.starter, ex.language, ex.tests ?? [], { ...ex, typecheck: true })).pass;
          if (starterPasses) errors.push(`${ex.id}: starter already passes all tests`);
          // Refactor-under-green: the starter must already pass the tests; only the structure rules may fail.
          if (ex.refactor && ex.tests?.length) {
            const green = await gradeCode(ex.starter, ex.language, ex.tests, { ...ex, typecheck: false, structure: undefined, forbid: undefined });
            if (!green.pass) errors.push(`${ex.id}: a refactor starter must pass the tests (it is the working code to restructure) — ${green.results.filter((r) => !r.pass).map((r) => `${r.name}: ${r.message ?? ''}`).join(' | ').slice(0, 200)}`);
          }
        }
      } catch (err) {
        errors.push(`${ex.id}: grader crashed — ${String(err).slice(0, 200)}`);
      }
      done++;
      if (done % 100 === 0) console.log(`  ${done}/${codeExercises.length}`);
    }
  });
  await Promise.all(workers);
  const ms = Math.round(performance.now() - started);
  console.log(`Graded ${codeExercises.length} exercises in ${(ms / 1000).toFixed(1)} s; ${typeChecked} reference solutions type-checked.`);
  // --mutate: the mutation smoke test (tools/mutate.mjs) for the selected course; survivors are warnings.
  if (args.includes('--mutate') && only) {
    const { mutateCourse } = await import('./mutate.mjs');
    console.log('Mutation smoke test...');
    const r = await mutateCourse(only, { concurrency: workerCount, log: () => {} });
    console.log(`  ${r.mutants} mutants, ${r.survived} survivors in ${r.exercisesWithSurvivors} exercises (opus55review/impl/mutants/${only}.json)`);
    for (const [id, list] of Object.entries(r.survivors))
      for (const s of list.filter((x) => !x.maybeEquivalent)) warnings.push(`${id}: mutant survives [${s.class}] ${s.description}`);
  }
  await stopTypechecker();
}

if (writeOptOut && !skipRun) {
  // Rebuild the opt-out entries of the courses just validated; keep everyone else's.
  const courseIds = new Set(validatedCourses);
  let previous = [];
  try { previous = JSON.parse(fs.readFileSync(TYPECHECK_OPTOUT_FILE, 'utf8')); } catch {}
  const kept = (Array.isArray(previous) ? previous : []).filter((id) => typeof id === 'string' && !courseIds.has(id.split('/')[0]));
  const next = [...new Set([...kept, ...optOutIds.keys()])].sort();
  fs.writeFileSync(TYPECHECK_OPTOUT_FILE, JSON.stringify(next, null, 1) + '\n');
  console.log(`\nType-check opt-out: ${optOutIds.size} in ${[...courseIds].join(', ')}; ${next.length} total in ${path.relative(process.cwd(), TYPECHECK_OPTOUT_FILE)}`);
  for (const [id, why] of optOutIds) console.log(`  - ${id}: ${why}`);
}

if (warnings.length) {
  console.warn(`\n${warnings.length} WARNINGS:`);
  for (const w of warnings) console.warn('  - ' + w);
}
if (errors.length) {
  console.error(`\n${errors.length} ERRORS:`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('\nAll content valid. ✓');
