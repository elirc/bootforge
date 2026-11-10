#!/usr/bin/env node
// Proves that a project's steps work in order:
//   1. on the untouched starter, step 1's check fails;
//   2. for each step: its check fails before its solution is applied, and after applying the
//      solution snapshot (cumulatively) that check and every earlier check pass.
// Usage: node tools/validate-project.mjs --project <id> [--keep]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO, linkModules, readProject, removeWorkspace, runChecks } from './bf.mjs';

const args = process.argv.slice(2);
const projectId = args[args.indexOf('--project') + 1];
if (!args.includes('--project') || !projectId) {
  console.error('Usage: node tools/validate-project.mjs --project <id> [--keep]');
  process.exit(2);
}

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
for (const step of project.steps) {
  for (const url of step.lessons) {
    const [, , courseId, moduleId, lessonId] = url.split('/');
    if (!course(courseId)?.modules.find((module) => module.id === moduleId)?.lessons.some((lesson) => lesson.id === lessonId)) problem(`step "${step.id}" links to ${url}, which is not a lesson.`);
  }
}
if (problems.length) process.exit(1);

// ---- Steps in order ----
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), `bf-validate-${project.id}-`));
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
