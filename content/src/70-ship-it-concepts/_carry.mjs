import { writtenEx } from '../_lib.mjs';

// Ship It: concepts (course 70) keeps the strongest concept, spot and quiz items of the archived courses
// git-workflow (43), node-tooling (44) and deployment-ops (45). Those specs stay in the repo (archived, never deleted),
// so the items are imported from them instead of copied by hand: `carry()` clones one exercise, drops what only made
// sense in the old course (its `reviewOf` chain, explicit tier, module skills such as `git-workflow/merging`) and
// applies overrides (a self-contained prompt, rebalanced quiz options). The old courses are read-only.
import commitsSnapshots from '../43-git-workflow/commits-snapshots.mjs';
import branchesRefs from '../43-git-workflow/branches-refs.mjs';
import merging from '../43-git-workflow/merging.mjs';
import rewritingHistory from '../43-git-workflow/rewriting-history.mjs';
import collaboration from '../43-git-workflow/collaboration.mjs';
import gitLab from '../43-git-workflow/practice-lab.mjs';
import packages from '../44-node-tooling/packages.mjs';
import dependencies from '../44-node-tooling/dependencies.mjs';
import scriptsConfig from '../44-node-tooling/scripts-config.mjs';
import moduleResolution from '../44-node-tooling/module-resolution.mjs';
import qualityMonorepos from '../44-node-tooling/quality-monorepos.mjs';
import toolingLab from '../44-node-tooling/practice-lab.mjs';
import configEnvironments from '../45-deployment-ops/config-environments.mjs';
import containers from '../45-deployment-ops/containers.mjs';
import ciPipelines from '../45-deployment-ops/ci-pipelines.mjs';
import healthDeploys from '../45-deployment-ops/health-deploys.mjs';
import flagsOps from '../45-deployment-ops/flags-ops.mjs';
import opsLab from '../45-deployment-ops/practice-lab.mjs';

const SOURCES = {
  git: [commitsSnapshots, branchesRefs, merging, rewritingHistory, collaboration, gitLab],
  tooling: [packages, dependencies, scriptsConfig, moduleResolution, qualityMonorepos, toolingLab],
  ops: [configEnvironments, containers, ciPipelines, healthDeploys, flagsOps, opsLab],
};

/** `git:merging/line-merges` → the old lesson object. */
function oldLesson(where) {
  const [course, path] = where.split(':');
  const [moduleId, lessonId] = path.split('/');
  const mod = (SOURCES[course] ?? []).find((m) => m.id === moduleId);
  const found = mod?.lessons.find((l) => l.id === lessonId);
  if (!found) throw new Error(`carry: no lesson ${where}`);
  return found;
}

/**
 * carry('git:merging/line-merges', 'quiz-conflict-sections', { prompt: '…' }) → a fresh copy of that exercise.
 * Override `skills` to replace them; old module skills (with a slash) are always dropped.
 */
export function carry(where, slug, overrides = {}) {
  const ex = oldLesson(where).exercises.find((e) => e.id === slug);
  if (!ex) throw new Error(`carry: no exercise ${slug} in ${where}`);
  const { reviewOf, tier, skills, ...rest } = structuredClone(ex);
  const keptSkills = (skills ?? []).filter((s) => !s.includes('/'));
  const out = { ...rest, ...(keptSkills.length ? { skills: keptSkills } : {}), ...overrides };
  if (overrides.skills === null) delete out.skills;
  return out;
}

/** Several carried items from one old lesson, in the order given. */
export const carryAll = (where, slugs) => slugs.map((slug) => carry(where, slug));

/** The core explain-back: 2–3 sentences, 2–3 rubric points, a model answer of 200–350 characters. */
export function explainBack({ slug, title, prompt, solution, rubric, hints = [], explanation, skills }) {
  if (solution.length < 200 || solution.length > 350) throw new Error(`explain-back ${slug}: model answer is ${solution.length} characters (200-350)`);
  if (rubric.length < 2 || rubric.length > 3) throw new Error(`explain-back ${slug}: 2-3 rubric points`);
  return writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, ...(skills ? { skills } : {}), starter: '', difficulty: 2, tier: 'core' });
}

/** Markdown link to a step of the real ship-it project. */
export const step = (id, title) => `[ship-it, step "${title}"](/projects/ship-it?step=${id})`;

/** Markdown link to a lesson. */
export const lessonLink = (path, title) => `[${title}](/lesson/${path})`;

/**
 * Add distractors to worked-example checkpoints that had only two options: `{ <step index>: ['option', ...] }`.
 * The correct answer keeps its index.
 */
export function withOptions(ex, extra) {
  const steps = ex.steps.map((s, i) => (extra[i] ? { ...s, options: [...s.options, ...extra[i]] } : s));
  for (const i of Object.keys(extra)) if (!ex.steps[i]?.options) throw new Error(`withOptions ${ex.id}: step ${i} has no checkpoint`);
  return { ...ex, steps };
}

/**
 * Rewrite worked-example checkpoint options: `{ <step index>: [correct, ...distractors] }`. Used to remove the
 * "correct option is the longest" tell from carried items; the server shuffles option order.
 */
export function reoption(ex, byStep, { rewrite = [] } = {}) {
  const steps = ex.steps.map((s, i) => {
    const opts = byStep[i];
    if (!opts) return s;
    if (!s.options) throw new Error(`reoption ${ex.id}: step ${i} has no checkpoint`);
    // Guard against a wrong step index: the correct option stays the same unless the step is listed in `rewrite`.
    if (!rewrite.includes(i) && opts[0] !== s.options[s.answerIndex]) throw new Error(`reoption ${ex.id}: step ${i} correct option changed from "${s.options[s.answerIndex]}"`);
    return { ...s, options: opts, answerIndex: 0 };
  });
  return { ...ex, steps };
}

/**
 * Append fnEx-style cases to a carried function exercise (boundary cases that pin behaviour the archived tests left
 * open, found by tools/mutate.mjs). `cases`: [{ args, expect }].
 */
export function withCases(ex, fn, cases) {
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}`,
    input: c.args,
    code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const got = mod.${fn}(...${JSON.stringify(c.args)});
      assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});
    `,
  }));
  return { ...ex, tests: [...ex.tests, ...tests] };
}

/** Mark an item core (the lesson's main practice). */
export const core = (ex) => ({ ...ex, tier: 'core' });
