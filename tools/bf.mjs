#!/usr/bin/env node
// bf: the BootForge project tool. It copies a project's starter files into a folder you own,
// runs a step's checks against your code, and reports passed steps to the BootForge server.
//
//   npm run bf -- <command>              from the BootForge folder
//   node <BootForge>/tools/bf.mjs <command>   from your project folder
//
// The functions exported here are also used by tools/validate-project.mjs and server/projects.ts.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_FILE = '.bootforge.json';
// `||`, not `??`: an environment variable set to the empty string means "use the default".
const projectsDir = () => path.resolve(process.env.BOOTFORGE_PROJECTS || path.join(REPO, 'content', 'projects'));
const serverUrl = () => (process.env.BOOTFORGE_URL || 'http://localhost:8020').replace(/\/+$/, '');

// ---- Projects on disk ----

const ID = /^[a-z0-9][a-z0-9-]*$/;
const two = (n) => String(n).padStart(2, '0');

/**
 * Reads content/projects/<id>/project.json and resolves each step's files.
 * Throws with a readable message when the project is malformed.
 */
export function readProject(id, root = projectsDir()) {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error(`"${id}" is not a valid project id.`);
  const dir = path.join(root, id);
  const file = path.join(dir, 'project.json');
  if (!fs.existsSync(file)) throw new Error(`There is no project named "${id}".`);
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (raw.id !== id) throw new Error(`${file}: "id" must be "${id}".`);
  for (const key of ['title', 'summary']) if (typeof raw[key] !== 'string' || !raw[key].trim()) throw new Error(`${file}: "${key}" is required.`);
  if (!Array.isArray(raw.steps) || !raw.steps.length) throw new Error(`${file}: "steps" must be a non-empty list.`);
  const seen = new Set();
  const steps = raw.steps.map((step, index) => {
    if (typeof step?.id !== 'string' || !ID.test(step.id) || seen.has(step.id)) throw new Error(`${file}: step ${index + 1} needs a unique id made of lowercase letters, digits and dashes.`);
    seen.add(step.id);
    if (typeof step.title !== 'string' || !step.title.trim()) throw new Error(`${file}: step "${step.id}" needs a title.`);
    if (!Number.isInteger(step.xp) || step.xp < 0 || step.xp > 500) throw new Error(`${file}: step "${step.id}" needs a whole-number xp from 0 to 500.`);
    const lessons = step.lessons ?? [];
    if (!Array.isArray(lessons) || lessons.some((url) => typeof url !== 'string' || !/^\/lesson\/[\w-]+\/[\w-]+\/[\w-]+$/.test(url))) throw new Error(`${file}: step "${step.id}" lessons must look like /lesson/<course>/<module>/<lesson>.`);
    const slug = `${two(index + 1)}-${step.id}`;
    return {
      id: step.id, title: step.title, xp: step.xp, lessons, number: index + 1, slug,
      stepFile: path.join(dir, 'steps', `${slug}.md`),
      checkFile: path.join(dir, 'checks', `${slug}.test.mjs`),
      solutionDir: path.join(dir, 'solutions', slug),
    };
  });
  const prerequisites = raw.prerequisites ?? [];
  if (!Array.isArray(prerequisites) || prerequisites.some((course) => typeof course !== 'string')) throw new Error(`${file}: "prerequisites" must be a list of course ids.`);
  return { id, title: raw.title, summary: raw.summary, draft: raw.draft === true, prerequisites, steps, dir, starterDir: path.join(dir, 'starter') };
}

/** Every listed project, in folder order. Drafts and broken projects are left out (broken ones with a warning). */
export function loadProjects({ includeDrafts = false, root = projectsDir() } = {}) {
  if (!fs.existsSync(root)) return [];
  const projects = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory() || !fs.existsSync(path.join(root, entry.name, 'project.json'))) continue;
    try {
      const project = readProject(entry.name, root);
      const missing = project.steps.find((step) => !fs.existsSync(step.stepFile) || !fs.existsSync(step.checkFile));
      if (missing) throw new Error(`step "${missing.id}" has no instructions or no check file.`);
      if (!project.draft || includeDrafts) projects.push(project);
    } catch (error) {
      console.warn(`[projects] skipped ${entry.name}: ${error.message}`);
    }
  }
  return projects;
}

// ---- Workspaces ----

const isInside = (parent, child) => {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};

/**
 * Makes `import express from 'express'` work in a workspace outside the BootForge folder by linking
 * its node_modules to BootForge's. Inside the BootForge folder Node finds the packages by itself.
 */
export function linkModules(dir) {
  const link = path.join(dir, 'node_modules');
  if (isInside(REPO, path.resolve(dir)) || fs.existsSync(link)) return false;
  // A junction needs no administrator rights on Windows; elsewhere this is a normal symlink.
  fs.symlinkSync(path.join(REPO, 'node_modules'), link, 'junction');
  return true;
}

/** Deletes a workspace without following the node_modules link into BootForge's own packages. */
export function removeWorkspace(dir) {
  const link = path.join(dir, 'node_modules');
  let stat = null;
  try { stat = fs.lstatSync(link); } catch { /* No link. */ }
  if (stat?.isSymbolicLink()) {
    try { fs.rmdirSync(link); } catch { fs.unlinkSync(link); }
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}

const readConfig = (dir) => {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(dir, CONFIG_FILE), 'utf8'));
    return typeof config?.projectId === 'string' ? config : null;
  } catch { return null; }
};
const writeConfig = (dir, config) => fs.writeFileSync(path.join(dir, CONFIG_FILE), `${JSON.stringify(config, null, 2)}\n`);

/** Where the command was typed. npm changes the working directory to the package root and keeps the original here. */
const invokedFrom = () => path.resolve(process.env.INIT_CWD || process.cwd());

// ---- Running checks ----

const sameFile = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

function failureMessage(error) {
  const cause = error?.cause ?? error;
  const text = String((typeof cause === 'object' && cause !== null ? cause.message : cause) ?? error?.message ?? 'The check failed.');
  return text.trim() || 'The check failed.';
}

/** What a crashed check file printed, without the stack frames. */
const crashSummary = (output) => output.split(/\r?\n/).filter((line) => line.trim() && !/^\s+at |^Node\.js v/.test(line)).slice(0, 8).join('\n');

/**
 * Runs the check files of `steps` (in parallel, each in its own Node process, the same way
 * `node --test` does) against the workspace. Resolves to one result per step:
 * { step, pass, checks: [{ name, pass, message? }] }.
 */
export async function runChecks(steps, workspaceDir) {
  const workspace = path.resolve(workspaceDir);
  const results = steps.map((step) => ({ step, pass: false, checks: [], output: '' }));
  const resultFor = (file) => results.find((result) => file && sameFile(result.step.checkFile, file));

  const saved = { cwd: process.cwd(), env: { BOOTFORGE_WORKSPACE: process.env.BOOTFORGE_WORKSPACE, NODE_PATH: process.env.NODE_PATH, NODE_OPTIONS: process.env.NODE_OPTIONS } };
  process.env.BOOTFORGE_WORKSPACE = workspace;
  process.env.NODE_PATH = [path.join(REPO, 'node_modules'), saved.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  // node:sqlite prints an ExperimentalWarning on Node 22; it is noise for the learner.
  if (!/disable-warning=ExperimentalWarning/.test(saved.env.NODE_OPTIONS ?? '')) process.env.NODE_OPTIONS = `${saved.env.NODE_OPTIONS ?? ''} --disable-warning=ExperimentalWarning`.trim();
  process.chdir(workspace);
  try {
    // Loaded here, not at the top: the server imports this file for its project loader and never runs checks.
    const { run } = await import('node:test');
    const stream = run({ files: steps.map((step) => step.checkFile), concurrency: 4, timeout: 600_000 });
    for await (const event of stream) {
      const data = event.data ?? {};
      const result = resultFor(data.file);
      if (!result) continue;
      if (event.type === 'test:stderr' || event.type === 'test:stdout') { result.output += data.message ?? ''; continue; }
      if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
      if (data.nesting !== 0 || data.details?.type === 'suite') continue;
      // A check file that crashes before any test ran is reported under the file's own name.
      const crashed = event.type === 'test:fail' && sameFile(data.name, data.file);
      result.checks.push(event.type === 'test:pass'
        ? { name: data.name, pass: true }
        : { name: crashed ? 'the check file could not run' : data.name, pass: false, message: crashed ? (crashSummary(result.output) || failureMessage(data.details?.error)) : failureMessage(data.details?.error) });
    }
  } finally {
    process.chdir(saved.cwd);
    for (const [key, value] of Object.entries(saved.env)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
  for (const result of results) {
    if (!result.checks.length) result.checks.push({ name: 'the check file could not run', pass: false, message: crashSummary(result.output) || 'No checks were reported.' });
    result.pass = result.checks.every((check) => check.pass);
  }
  return results;
}

// ---- Terminal output ----

const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (colour ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = paint(32); const red = paint(31); const dim = paint(2); const bold = paint(1);
const say = (text = '') => console.log(text);
const indent = (text, spaces) => text.split('\n').map((line) => ' '.repeat(spaces) + line).join('\n');

function printResult(result, total) {
  say(bold(`Step ${result.step.number} of ${total}: ${result.step.title}`));
  say();
  for (const check of result.checks) {
    say(`  ${check.pass ? green('✓') : red('✗')} ${check.name}`);
    if (!check.pass && check.message) say(dim(indent(check.message, 6)));
  }
  const passed = result.checks.filter((check) => check.pass).length;
  say();
  say(`${passed} of ${result.checks.length} checks passed.`);
}

// ---- Talking to the BootForge server ----

/** Returns { status, data }, or null when the server cannot be reached. */
async function api(method, pathname, body) {
  try {
    const response = await fetch(`${serverUrl()}${pathname}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* Not our server, or an HTML error page. */ }
    return { status: response.status, data };
  } catch {
    return null;
  }
}

const serverDownNote = () => [
  `The BootForge server is not reachable at ${serverUrl()}, so this result is not recorded in the app yet.`,
  `Start it (npm run dev in ${REPO}) and run the same command again.`,
].join('\n');

// ---- Commands ----

const selfCommand = (args) => `node "${path.join(REPO, 'tools', 'bf.mjs')}" ${args}`;

class UsageError extends Error {}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--project' || arg === '--dir') {
      if (argv[i + 1] === undefined) throw new UsageError(`${arg} needs a value.`);
      flags[arg.slice(2)] = argv[++i];
    } else if (arg.startsWith('--')) throw new UsageError(`Unknown option ${arg}.`);
    else positional.push(arg);
  }
  return { positional, flags };
}

/** Finds the workspace a command applies to: --dir, the folder you are in (or a parent), --project, or the only one under workspace/. */
async function findWorkspace(flags) {
  const fromDir = (dir) => {
    const config = readConfig(dir);
    return config ? { dir, config } : null;
  };
  if (flags.dir) {
    const found = fromDir(path.resolve(invokedFrom(), flags.dir));
    if (!found) throw new UsageError(`${path.resolve(invokedFrom(), flags.dir)} is not a BootForge project folder (it has no ${CONFIG_FILE}).`);
    return found;
  }
  if (!flags.project) {
    for (let dir = invokedFrom(); ; dir = path.dirname(dir)) {
      const found = fromDir(dir);
      if (found) return found;
      if (path.dirname(dir) === dir) break;
    }
  }
  const root = path.join(REPO, 'workspace');
  const local = fs.existsSync(root)
    ? fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => fromDir(path.join(root, entry.name))).filter(Boolean)
    : [];
  if (flags.project) {
    const match = local.find((found) => found.config.projectId === flags.project);
    if (match) return match;
    const remote = await api('GET', `/api/projects/${encodeURIComponent(flags.project)}`);
    const registered = typeof remote?.data?.workspace === 'string' ? fromDir(remote.data.workspace) : null;
    if (registered?.config.projectId === flags.project) return registered;
    throw new UsageError(`No project folder found for "${flags.project}". Create one with: npm run bf -- init ${flags.project}`);
  }
  if (local.length === 1) return local[0];
  if (local.length > 1) throw new UsageError(`There are several project folders. Say which one: --project <id> (${local.map((found) => found.config.projectId).join(', ')}).`);
  throw new UsageError(`This is not a BootForge project folder. Run the command from inside your project, or create one with: npm run bf -- init <projectId>\nSee the available projects with: npm run bf -- list`);
}

function findStep(project, wanted) {
  const text = String(wanted).toLowerCase();
  const step = project.steps.find((candidate) => candidate.id === text || candidate.slug === text || String(candidate.number) === text.replace(/^0+(?=\d)/, ''));
  if (!step) throw new UsageError(`"${wanted}" is not a step of ${project.id}. Steps: ${project.steps.map((candidate) => `${candidate.number} ${candidate.id}`).join(', ')}.`);
  return step;
}

/** Step ids that count as done: the server's record when it is reachable, else the results kept in the project folder. */
function doneSteps(remote, config) {
  if (remote?.status === 200 && Array.isArray(remote.data?.steps)) return new Set(remote.data.steps.filter((step) => step.done).map((step) => step.id));
  return new Set(Object.keys(config.passed ?? {}));
}

async function openWorkspace(flags) {
  const { dir, config } = await findWorkspace(flags);
  const project = readProject(config.projectId);
  const remote = await api('GET', `/api/projects/${project.id}`);
  return { dir, config, project, remote, done: doneSteps(remote, config) };
}

async function commandList() {
  const projects = loadProjects();
  if (!projects.length) return say('There are no projects yet.');
  const remote = await api('GET', '/api/projects');
  const status = new Map((Array.isArray(remote?.data) ? remote.data : []).map((project) => [project.id, project]));
  for (const project of projects) {
    const known = status.get(project.id);
    say(`${bold(project.id)}  ${project.title}`);
    say(`  ${project.summary}`);
    say(`  ${known ? `${known.stepsDone} of ${known.stepsTotal} steps done` : `${project.steps.length} steps`}${known?.workspace ? `, folder: ${known.workspace}` : ''}`);
    say();
  }
  if (!remote) say(dim(`(Step status is not shown: the BootForge server is not reachable at ${serverUrl()}.)`));
  say(`Start one with: npm run bf -- init <projectId>`);
}

async function commandInit(positional) {
  const [projectId, where] = positional;
  if (!projectId) throw new UsageError('Usage: bf init <projectId> [folder]');
  const project = loadProjects().find((candidate) => candidate.id === projectId);
  if (!project) throw new UsageError(`There is no project named "${projectId}". See: npm run bf -- list`);
  const dir = where ? path.resolve(invokedFrom(), where) : path.join(REPO, 'workspace', project.id);
  if (fs.existsSync(dir) && (!fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) {
    throw new UsageError(`${dir} already exists and is not empty. Nothing was changed.\nPick another folder (bf init ${project.id} <folder>), or continue in that one with: ${selfCommand('status')}`);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(project.starterDir, dir, { recursive: true });
  writeConfig(dir, { projectId: project.id, repo: REPO });
  const linked = linkModules(dir);

  let git = 'not initialised (git was not found)';
  if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0) {
    git = spawnSync('git', ['init', '--quiet'], { cwd: dir, stdio: 'ignore' }).status === 0 ? 'initialised (make a commit after every step)' : 'git init failed; run it yourself';
  }
  const registered = await api('POST', `/api/projects/${project.id}/workspace`, { path: dir });

  say(`${green('✓')} Created ${project.title} in ${dir}`);
  say(`  git: ${git}`);
  if (linked) say('  node_modules is a link to the packages BootForge already has, so express works without npm install.');
  if (registered?.status !== 200) say(dim(`  The BootForge server is not reachable at ${serverUrl()}; the folder will be registered the next time you run a check.`));
  say();
  say('Open that folder in your editor. From inside it:');
  say(`  ${selfCommand('next')}     read the first step`);
  say(`  ${selfCommand('check')}    check your work`);
  say(`  ${selfCommand('status')}   see all steps`);
}

async function commandCheck(positional, flags) {
  const { dir, config, project, remote, done } = await openWorkspace(flags);
  const step = positional[0] ? findStep(project, positional[0]) : project.steps.find((candidate) => !done.has(candidate.id));
  if (!step) {
    say(`${green('✓')} Every step of ${project.title} is complete.`);
    return 0;
  }
  if (!fs.existsSync(step.checkFile)) throw new Error(`The check for step "${step.id}" is missing from ${project.dir}.`);
  linkModules(dir);
  if (remote && remote.data?.workspace !== dir) await api('POST', `/api/projects/${project.id}/workspace`, { path: dir });

  const [result] = await runChecks([step], dir);
  printResult(result, project.steps.length);
  if (!result.pass) {
    say(`Fix the first failing check and run the command again. The instructions: ${selfCommand(`next`)}`);
    return 1;
  }

  writeConfig(dir, { ...config, passed: { ...(config.passed ?? {}), [step.id]: new Date().toISOString() } });
  const summary = { checks: result.checks.length };
  const reported = await api('POST', `/api/projects/${project.id}/steps/${step.id}/complete`, { summary });
  say();
  if (!reported) {
    say(`${green('✓')} Step ${step.number} passes on your machine.`);
    say(serverDownNote());
    return 0;
  }
  if (reported.status === 409) {
    say(`${green('✓')} Step ${step.number} passes, but it is not recorded: ${reported.data?.error ?? 'an earlier step is not complete.'}`);
    say(`Run ${selfCommand('check')} to check the earlier step first.`);
    return 0;
  }
  if (reported.status !== 200) {
    say(`${green('✓')} Step ${step.number} passes, but the server answered ${reported.status}${reported.data?.error ? `: ${reported.data.error}` : ''}. Is ${serverUrl()} the BootForge server?`);
    return 0;
  }
  say(reported.data.xpAwarded
    ? `${green('✓')} Step ${step.number} complete. +${reported.data.xpAwarded} XP`
    : `${green('✓')} Step ${step.number} still passes (it was already recorded).`);
  const next = project.steps.find((candidate) => !(reported.data.steps ?? []).some((entry) => entry.id === candidate.id && entry.done));
  if (!next) say(`That was the last step. ${project.title} is finished.`);
  else say(`Next: step ${next.number}, ${next.title}. Read it with: ${selfCommand('next')}`);
  return 0;
}

async function commandNext(positional, flags) {
  const { project, remote, done } = await openWorkspace(flags);
  const step = positional[0] ? findStep(project, positional[0]) : project.steps.find((candidate) => !done.has(candidate.id));
  if (!step) return say(`${green('✓')} Every step of ${project.title} is complete.`);
  say(bold(`Step ${step.number} of ${project.steps.length}: ${step.title}  (${step.xp} XP)`));
  say();
  say(fs.readFileSync(step.stepFile, 'utf8').replace(/\r\n/g, '\n').trim());
  say();
  if (step.lessons.length) {
    say('Lessons to study if you are stuck:');
    for (const url of step.lessons) say(`  ${serverUrl()}${url}`);
    say();
  }
  say(`When you are ready: ${selfCommand('check')}`);
  if (!remote) say(dim(`(The BootForge server is not reachable at ${serverUrl()}; this is the next step according to the results kept in this folder.)`));
}

async function commandStatus(flags) {
  const { dir, project, remote, done } = await openWorkspace(flags);
  say(`${bold(project.title)}  (${project.id})`);
  say(`Folder: ${dir}`);
  say();
  const current = project.steps.find((step) => !done.has(step.id));
  for (const step of project.steps) {
    const mark = done.has(step.id) ? green('✓') : step === current ? '→' : ' ';
    say(`  ${mark} ${two(step.number)} ${step.title} ${dim(`(${step.id}, ${step.xp} XP)`)}`);
  }
  say();
  say(`${done.size} of ${project.steps.length} steps done.`);
  if (!remote) say(dim(`The BootForge server is not reachable at ${serverUrl()}; this shows the results kept in this folder.`));
  else if (remote.status !== 200) say(dim(`The server at ${serverUrl()} does not know this project (it answered ${remote.status}).`));
}

const HELP = `bf: build BootForge projects in your own editor.

  list                      show the projects
  init <projectId> [folder] copy a project's starter files (default folder: workspace/<projectId>)
  next [step]               print the instructions of the next step
  check [step]              run the checks of the next step (or a named one) and record a pass
  status                    show which steps are done

Options: --project <id> or --dir <folder> choose the project when you are not inside its folder.
The server address comes from BOOTFORGE_URL (default http://localhost:8020).`;

export async function main(argv) {
  try {
    const [command, ...rest] = argv;
    const { positional, flags } = parseArgs(rest);
    switch (command) {
      case 'list': await commandList(); return 0;
      case 'init': await commandInit(positional); return 0;
      case 'check': return await commandCheck(positional, flags);
      case 'next': await commandNext(positional, flags); return 0;
      case 'status': await commandStatus(flags); return 0;
      case undefined: case 'help': case '--help': case '-h': say(HELP); return 0;
      default: throw new UsageError(`Unknown command "${command}".\n\n${HELP}`);
    }
  } catch (error) {
    console.error(error instanceof UsageError ? error.message : `bf failed: ${error?.message ?? error}`);
    return 2;
  }
}

const invokedDirectly = process.argv[1] && sameFile(fs.realpathSync(process.argv[1]), fileURLToPath(import.meta.url));
if (invokedDirectly) process.exitCode = await main(process.argv.slice(2));
