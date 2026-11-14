#!/usr/bin/env node
// Proves that a project's steps work in order:
//   1. on the untouched starter, step 1's check fails;
//   2. for each step: its check fails before its solution is applied, and after applying the
//      solution snapshot (cumulatively) that check and every earlier check pass.
//   3. a mutation-testing step (one whose check reports a "Your suite catches X of Y" score) catches every
//      bug, announced or not, with the reference tests: BOOTFORGE_REQUIRE_ALL_MUTANTS=1 makes it fail otherwise.
//   0. files and links: every step lesson link opens a lesson of a course that is not archived (links into a
//      course listed in PENDING are printed as "pending" until its replacement exists).
// Usage: node tools/validate-project.mjs --project <id> [--scratch <dir>] [--keep] [--links-only]
// Every temporary file (the workspace, the checks' reference copies and mutants) goes under --scratch,
// else BOOTFORGE_SCRATCH, else the system temp folder; nothing is written into the repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO, linkModules, readProject, removeWorkspace, runChecks } from './bf.mjs';

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const projectId = option('--project');
if (!projectId) {
  console.error('Usage: node tools/validate-project.mjs --project <id> [--scratch <dir>] [--keep] [--links-only]');
  process.exit(2);
}
if (option('--scratch')) process.env.BOOTFORGE_SCRATCH = path.resolve(option('--scratch'));
const scratchRoot = path.resolve(process.env.BOOTFORGE_SCRATCH || os.tmpdir());
fs.mkdirSync(scratchRoot, { recursive: true });
process.env.BOOTFORGE_REQUIRE_ALL_MUTANTS = '1';

const problems = [];
const problem = (message) => { problems.push(message); console.error(`  ✗ ${message}`); };

let project;
try { project = readProject(projectId); } catch (error) { console.error(`✗ ${error.message}`); process.exit(1); }
console.log(`Validating project ${project.id}: ${project.steps.length} steps${project.draft ? ' (draft)' : ''}`);

// ---- Files and links ----
if (!fs.existsSync(project.starterDir) || !fs.readdirSync(project.starterDir).length) problem('starter/ is missing or empty.');
for (const step of project.steps) {
  if (!fs.existsSync(step.stepFile)) problem(`steps/${step.slug}.md is missing.`);
  else {
    const text = fs.readFileSync(step.stepFile, 'utf8');
    if (!/^- \[ \] /m.test(text)) problem(`steps/${step.slug}.md has no acceptance checklist ("- [ ] ..." lines).`);
    if (!/stuck/i.test(text)) problem(`steps/${step.slug}.md has no "if you are stuck" section.`);
  }
  if (!fs.existsSync(step.checkFile)) problem(`checks/${step.slug}.test.mjs is missing.`);
  if (!fs.existsSync(step.solutionDir) || !fs.readdirSync(step.solutionDir).length) problem(`solutions/${step.slug}/ is missing or empty.`);
}

const courses = new Map();
const course = (id) => {
  if (!courses.has(id)) {
    const file = path.join(REPO, 'content', 'build', `${id}.json`);
    courses.set(id, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);
  }
  return courses.get(id);
};
for (const id of project.prerequisites) if (!course(id)) problem(`prerequisite "${id}" is not a course.`);
for (const id of project.unlockAfter) if (!course(id)) problem(`unlockAfter "${id}" is not a course.`);
// A step link must open a live lesson: a link into an archived course sends the learner to the Archive.
let archived = {};
try { archived = JSON.parse(fs.readFileSync(path.join(REPO, 'content', 'archive.json'), 'utf8')).courses ?? {}; } catch { /* No archive file: nothing is archived. */ }
// Courses whose replacement does not exist yet: their links are reported, not failed.
// ship-it-concepts landed (c14) and 43-45 are archived, so nothing is pending; add a course id here while its
// replacement is still being written.
const PENDING = new Set([]);
const pending = [];
const checkLink = (where, url) => {
  const [, , courseId, moduleId, lessonId] = url.split('/');
  if (!course(courseId)?.modules.find((module) => module.id === moduleId)?.lessons.some((lesson) => lesson.id === lessonId)) problem(`${where} links to ${url}, which is not a lesson.`);
  else if (PENDING.has(courseId)) pending.push(`${where} links to ${url} (${courseId} is being replaced; re-point it when the new course exists)`);
  else if (archived[courseId]) problem(`${where} links to ${url}, but ${courseId} is archived${archived[courseId].replacedBy?.length ? ` (replaced by ${archived[courseId].replacedBy.join(', ')})` : ''}.`);
};
for (const step of project.steps) {
  for (const url of step.lessons) checkLink(`step "${step.id}"`, url);
  // Lesson links inside the instructions (the "Before you start" list, "If you are stuck") follow the same rule.
  if (fs.existsSync(step.stepFile)) {
    const text = fs.readFileSync(step.stepFile, 'utf8');
    for (const match of text.matchAll(/\]\((\/lesson\/[^)\s#?]+)/g)) {
      if (/^\/lesson\/[\w-]+\/[\w-]+\/[\w-]+$/.test(match[1])) checkLink(`steps/${step.slug}.md`, match[1]);
      else problem(`steps/${step.slug}.md links to ${match[1]}, which is not a /lesson/<course>/<module>/<lesson> link.`);
    }
  }
}
for (const line of pending) console.log(`  pending: ${line}`);
if (problems.length) process.exit(1);
if (args.includes('--links-only')) {
  console.log(`Project ${project.id} files and links valid${pending.length ? ` (${pending.length} pending)` : ''}. ✓`);
  process.exit(0);
}

// ---- Steps in order ----
const workspace = fs.mkdtempSync(path.join(scratchRoot, `bf-validate-${project.id}-`));
const started = Date.now();
const describe = (result) => result.checks.filter((check) => !check.pass).map((check) => `      ${check.name}\n${String(check.message ?? '').split('\n').map((line) => `        ${line}`).join('\n')}`).join('\n');

try {
  fs.cpSync(project.starterDir, workspace, { recursive: true });
  linkModules(workspace);

  for (const step of project.steps) {
    const [before] = await runChecks([step], workspace);
    if (before.pass) problem(`step ${step.number} (${step.id}): the check already passes before the step's solution is applied${step.number === 1 ? ' (on the bare starter)' : ''}.`);

    fs.cpSync(step.solutionDir, workspace, { recursive: true });
    const results = await runChecks(project.steps.slice(0, step.number), workspace);
    const failed = results.filter((result) => !result.pass);
    for (const result of failed) {
      problem(`after the solution of step ${step.number} (${step.id}), the check of step ${result.step.number} (${result.step.id}) fails:\n${describe(result)}`);
    }
    if (!before.pass && !failed.length) {
      const count = results.reduce((sum, result) => sum + result.checks.length, 0);
      console.log(`  ✓ step ${step.number} ${step.id}: fails before, passes after; ${count} checks across steps 1-${step.number} pass`);
      for (const note of results.at(-1).notes ?? []) console.log(`      ${note}`);
    }
    if (failed.length) break; // Later steps build on this one; their failures would only be noise.
  }
} finally {
  if (args.includes('--keep')) console.log(`Workspace kept at ${workspace}`);
  else removeWorkspace(workspace);
}

if (problems.length) {
  console.error(`Project ${project.id} is NOT valid: ${problems.length} problem${problems.length === 1 ? '' : 's'}.`);
  process.exit(1);
}
console.log(`  (${((Date.now() - started) / 1000).toFixed(1)}s)`);
console.log(`Project ${project.id} valid. ✓`);
