#!/usr/bin/env node
// bf: the BootForge project tool. It copies a project's starter files into a folder you own,
// runs a step's checks against your code, and reports passed steps to the BootForge server.
//
//   npm run bf -- <command>              from the BootForge folder
//   node <BootForge>/tools/bf.mjs <command>   from your project folder
//
// The functions exported here are also used by tools/validate-project.mjs and server/projects.ts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_FILE = '.bootforge.json';
// `||`, not `??`: an environment variable set to the empty string means "use the default".
const projectsDir = () => path.resolve(process.env.BOOTFORGE_PROJECTS || path.join(REPO, 'content', 'projects'));
const serverUrl = () => (process.env.BOOTFORGE_URL || 'http://localhost:8020').replace(/\/+$/, '');

// ---- Projects on disk ----

const ID = /^[a-z0-9][a-z0-9-]*$/;
const KEY_IDEA = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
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
    // Optional extra skill ids (concept or module ids) a pass counts as evidence for, besides the lessons' modules.
    const skills = step.skills ?? [];
    if (!Array.isArray(skills) || skills.some((id) => typeof id !== 'string' || !id.trim() || id.length > 200)) throw new Error(`${file}: step "${step.id}" skills must be a list of skill ids.`);
    // Optional key ideas (content/key-ideas, "<course>/<module>/<idea>") a pass retrieves; the server passes them to onStepPassed.
    const keyIdeas = step.keyIdeas ?? [];
    if (!Array.isArray(keyIdeas) || keyIdeas.some((id) => typeof id !== 'string' || !KEY_IDEA.test(id)) || new Set(keyIdeas).size !== keyIdeas.length) throw new Error(`${file}: step "${step.id}" keyIdeas must be a list of distinct key idea ids like "<course>/<module>/<idea>".`);
    const slug = `${two(index + 1)}-${step.id}`;
    return {
      id: step.id, title: step.title, xp: step.xp, lessons, skills, keyIdeas, number: index + 1, slug,
      stepFile: path.join(dir, 'steps', `${slug}.md`),
      checkFile: path.join(dir, 'checks', `${slug}.test.mjs`),
      solutionDir: path.join(dir, 'solutions', slug),
    };
  });
  const prerequisites = raw.prerequisites ?? [];
  if (!Array.isArray(prerequisites) || prerequisites.some((course) => typeof course !== 'string')) throw new Error(`${file}: "prerequisites" must be a list of course ids.`);
  // The courses whose core must be finished before Today offers the project (defaults to the prerequisites).
  const unlockAfter = raw.unlockAfter ?? prerequisites;
  if (!Array.isArray(unlockAfter) || unlockAfter.some((course) => typeof course !== 'string')) throw new Error(`${file}: "unlockAfter" must be a list of course ids.`);
  return { id, title: raw.title, summary: raw.summary, draft: raw.draft === true, prerequisites, unlockAfter, steps, dir, starterDir: path.join(dir, 'starter') };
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

/**
 * A fresh folder for a check's temporary files (reference copies, mutants), outside the BootForge folder:
 * under BOOTFORGE_SCRATCH when it is set, else the system temp folder. It gets a node_modules link to
 * BootForge's packages, so code copied into it (or into a subfolder) can import express, react, esbuild...
 * Returns { dir, remove }.
 */
export function makeScratch(prefix = 'bf') {
  const root = path.resolve(process.env.BOOTFORGE_SCRATCH || os.tmpdir());
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, `${prefix.replace(/[^\w-]/g, '_')}-`));
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
  return { dir, remove: () => removeWorkspace(dir) };
}

// ---- Mutation testing of the learner's own tests (task-api and task-web step 9 use these) ----

/** Applies one text replacement to a copied reference file; throws when `find` is not there exactly once. */
export function applyPatch(dir, { file, find, replace }) {
  const target = path.join(dir, file);
  // Line endings depend on how the files were checked out; patches are written with \n.
  const source = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
  if (source.split(find).length !== 2) throw new Error(`This check is out of date: the reference ${file} no longer contains the line it breaks. Please report this; it is not a problem with your code.`);
  fs.writeFileSync(target, source.replace(find, () => replace));
}

/**
 * Runs test files with `node --test` in `cwd` without blocking the event loop.
 * Resolves to { ok, timedOut, pass, fail, failed: string[], stderr }.
 */
export function runTestSuite(cwd, files, { timeout = 120_000, env = {} } = {}) {
  return new Promise((resolve) => {
    const childEnv = { ...process.env, ...env };
    delete childEnv.NODE_TEST_CONTEXT; // Otherwise the child reports to the parent test runner instead of printing TAP.
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--test', '--test-reporter=tap', ...files], { cwd, env: childEnv, windowsHide: true });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
    const finish = (code) => {
      clearTimeout(timer);
      const count = (name) => Number(new RegExp(`^# ${name} (\\d+)$`, 'm').exec(stdout)?.[1] ?? 0);
      const failed = [...stdout.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((match) => match[1].trim()).filter((name) => !files.some((file) => name.endsWith(path.basename(file))));
      resolve({ ok: code === 0 && !timedOut, timedOut, pass: count('pass'), fail: count('fail'), failed: [...new Set(failed)], stderr: stderr.trim().slice(0, 600) });
    };
    child.on('error', () => finish(1));
    child.on('close', finish);
  });
}

/** Maps `items` through an async `fn`, at most `limit` at a time, keeping the order. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const index = next++; results[index] = await fn(items[index], index); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Folders and files that never change what a check sees, and would only make hashing slow.
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.tmp']);
const SKIP_FILE = /\.(db|db-shm|db-wal|db-journal|log)$/;

/** A hash of every file a check could read in `dir` (names and contents, in a stable order). */
export function treeHash(dir, { skipConfig = true } = {}) {
  const hash = createHash('sha256');
  const walk = (relative) => {
    let entries = [];
    try { entries = fs.readdirSync(path.join(dir, relative), { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(name); continue; }
      if (!entry.isFile() || SKIP_FILE.test(entry.name) || (skipConfig && name === CONFIG_FILE)) continue;
      hash.update(name).update('\0').update(fs.readFileSync(path.join(dir, name))).update('\0');
    }
  };
  walk('');
  return hash.digest('hex');
}

/**
 * Runs `git <args>` in `dir` and returns spawnSync's result ({ status, stdout, stderr, error }).
 * GIT_CEILING_DIRECTORIES is the parent of `dir`, so git never walks up into an outer repository
 * (a workspace under a home folder that is itself a repository must not stage that home folder).
 * A call that takes longer than `timeout` ms is killed; `error` then explains it in plain words.
 */
export function runGit(dir, args, { timeout = 30_000, env = {} } = {}) {
  const cwd = path.resolve(dir);
  const result = spawnSync('git', args, {
    cwd, encoding: 'utf8', timeout, windowsHide: true,
    env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(cwd), ...env },
  });
  if (result.error?.code === 'ETIMEDOUT' || (result.status === null && result.signal)) {
    result.error = new Error(`git ${args.join(' ')} took longer than ${timeout >= 1000 ? `${Math.round(timeout / 1000)} s` : `${timeout} ms`} in ${cwd} and was stopped. Is node_modules (or another large folder) missing from .gitignore?`);
    result.status = null;
  }
  return result;
}

/**
 * Makes sure `.gitignore` in `dir` ignores node_modules (bf links it to BootForge's own packages, and
 * `git add -A` would otherwise walk every package). Appends the line when it is missing; returns true then.
 */
export function ensureIgnored(dir, entry = 'node_modules') {
  const file = path.join(dir, '.gitignore');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  // A trailing slash ("node_modules/") matches folders only, and a link is not a folder on every system.
  const covered = text.split(/\r?\n/).some((line) => ['', '/', '**/'].some((prefix) => line.trim() === `${prefix}${entry}`));
  if (covered) return false;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(file, `${text}${text && !text.endsWith('\n') ? eol : ''}${entry}${eol}`);
  return true;
}

/**
 * The commit the workspace is at, when the workspace is the top of its own git repository:
 * { commit, subject, dirty }, else null (no git, no commits yet, or a folder inside another repository).
 */
export function gitInfo(dir) {
  const git = (...args) => runGit(dir, args, { timeout: 5000 });
  try {
    const top = git('rev-parse', '--show-toplevel');
    if (top.status !== 0 || !sameFile(top.stdout.trim(), dir)) return null;
    const head = git('rev-parse', '--short=10', 'HEAD');
    if (head.status !== 0) return null;
    return {
      commit: head.stdout.trim(),
      subject: git('log', '-1', '--format=%s').stdout?.trim().slice(0, 200) ?? '',
      dirty: Boolean(git('status', '--porcelain').stdout?.trim()),
    };
  } catch { return null; }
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
 * { step, pass, checks: [{ name, pass, message? }], notes: string[] }.
 * `notes` are the check file's `t.diagnostic(...)` lines, such as a mutation score.
 */
export async function runChecks(steps, workspaceDir) {
  const workspace = path.resolve(workspaceDir);
  const results = steps.map((step) => ({ step, pass: false, checks: [], notes: [], output: '' }));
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
      if (event.type === 'test:diagnostic') { if (data.message) result.notes.push(String(data.message)); continue; }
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
  if (result.notes?.length) {
    say();
    for (const note of result.notes) say(indent(note, 2));
  }
  say();
  say(`${passed} of ${result.checks.length} checks passed.`);
}

const stepRange = (steps) => (steps.length === 1 ? `step ${steps[0].number}` : `steps ${steps[0].number}-${steps.at(-1).number}`);

// ---- Build log ----

const day = (iso) => (typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : '');
const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/**
 * The build log as Markdown. `projects` is a list of
 * { id, title, workspace?, stepsTotal, entries: [{ number, title, completedAt, checks?, totalChecks?, commit?, subject?, dirty?, skills?: string[] }] }.
 * Used by `bf log` and by the server's /api/projects/log, so both print the same thing.
 */
export function buildLogMarkdown(projects, { generatedAt = new Date().toISOString() } = {}) {
  const lines = ['# Build log', '', `Exported from BootForge on ${day(generatedAt)}. Each row is a project step whose checks passed with \`bf check\` (every earlier step's checks passed too).`, ''];
  const started = projects.filter((project) => project.entries.length);
  if (!started.length) lines.push('No project steps are complete yet.', '');
  for (const project of started) {
    lines.push(`## ${project.title} (\`${project.id}\`)`, '');
    lines.push(`${project.entries.length} of ${project.stepsTotal} steps done.${project.workspace ? ` Folder: \`${project.workspace}\`` : ''}`, '');
    lines.push('| Date | Step | Checks passed | Commit |', '|---|---|---|---|');
    for (const entry of [...project.entries].sort((a, b) => a.number - b.number)) {
      const checks = Number.isInteger(entry.totalChecks) && entry.totalChecks > (entry.checks ?? 0)
        ? `${entry.checks} (${entry.totalChecks} in steps 1-${entry.number})`
        : Number.isInteger(entry.checks) ? String(entry.checks) : '';
      const commit = entry.commit ? `\`${entry.commit}\`${entry.subject ? ` ${cell(entry.subject)}` : ''}${entry.dirty ? ' (plus uncommitted changes)' : ''}` : '';
      lines.push(`| ${day(entry.completedAt)} | ${entry.number}. ${cell(entry.title)} | ${checks} | ${commit} |`);
    }
    const skills = [...new Set(project.entries.flatMap((entry) => entry.skills ?? []))];
    if (skills.length) lines.push('', `Skills shown: ${skills.join(', ')}.`);
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

// ---- Talking to the BootForge server ----

/** Returns { status, data }, or null when the server cannot be reached. */
async function api(method, pathname, body) {
  try {
    const response = await fetch(`${serverUrl()}${pathname}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      // Generous: the first report after a server start builds the skill catalog, which takes a while.
      signal: AbortSignal.timeout(30_000),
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
    if (arg === '--project' || arg === '--dir' || arg === '--out') {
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
  // Every real starter ignores node_modules; this is the safety net for one that does not.
  const ignored = ensureIgnored(dir);

  let git = 'not initialised (git was not found)';
  if (spawnSync('git', ['--version'], { stdio: 'ignore', timeout: 10_000, windowsHide: true }).status === 0) {
    git = runGit(dir, ['init', '--quiet']).status === 0 ? 'initialised (make a commit after every step)' : 'git init failed; run it yourself';
  }
  const registered = await api('POST', `/api/projects/${project.id}/workspace`, { path: dir });

  say(`${green('✓')} Created ${project.title} in ${dir}`);
  say(`  git: ${git}`);
  if (linked) say('  node_modules is a link to the packages BootForge already has, so express works without npm install.');
  if (ignored) say('  Added node_modules to .gitignore, so git leaves the linked packages alone.');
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
  // A step counts only when it and every step before it pass, so a later change cannot quietly break
  // earlier work. A step whose workspace and check files are unchanged since its last pass is not re-run.
  const steps = project.steps.slice(0, step.number);
  const missing = steps.find((candidate) => !fs.existsSync(candidate.checkFile));
  if (missing) throw new Error(`The check for step "${missing.id}" is missing from ${project.dir}.`);
  linkModules(dir);
  if (remote && remote.data?.workspace !== dir) await api('POST', `/api/projects/${project.id}/workspace`, { path: dir });

  const keyBase = `${treeHash(dir)}:${treeHash(project.dir, { skipConfig: false })}`;
  const keyOf = (candidate) => createHash('sha256').update(`${keyBase}:${candidate.id}`).digest('hex').slice(0, 32);
  const cache = { ...(config.checkCache ?? {}) };
  const stale = steps.filter((candidate) => cache[candidate.id]?.key !== keyOf(candidate));
  const ran = stale.length ? await runChecks(stale, dir) : [];
  const results = steps.map((candidate) => ran.find((result) => result.step === candidate)
    ?? { step: candidate, pass: true, cached: true, checks: [], notes: [], count: cache[candidate.id].checks });
  for (const result of ran) {
    if (result.pass) cache[result.step.id] = { key: keyOf(result.step), checks: result.checks.length };
    else delete cache[result.step.id];
  }
  const count = (result) => (result.cached ? result.count : result.checks.length);

  const target = results.at(-1);
  if (target.cached) say(`${bold(`Step ${step.number} of ${project.steps.length}: ${step.title}`)}\n\n  ${green('✓')} passes (nothing changed since its last check: ${target.count} checks)`);
  else printResult(target, project.steps.length);

  const earlier = results.slice(0, -1);
  const broken = earlier.filter((result) => !result.pass);
  if (earlier.length) {
    say();
    if (!broken.length) {
      const reused = earlier.filter((result) => result.cached).length;
      say(`${green('✓')} Every earlier step still passes (${stepRange(earlier.map((result) => result.step))}, ${earlier.reduce((sum, result) => sum + count(result), 0)} checks${reused ? `; ${reused} unchanged since the last check, not re-run` : ''}).`);
    }
    for (const result of broken) {
      const failing = result.checks.filter((check) => !check.pass);
      const passedBefore = done.has(result.step.id) || Boolean(config.passed?.[result.step.id]);
      say(red(passedBefore
        ? `✗ Regression in step ${result.step.number} (${result.step.title}): it passed before, and now ${failing.length} of ${result.checks.length} checks fail.`
        : `✗ Step ${result.step.number} (${result.step.title}) does not pass yet: ${failing.length} of ${result.checks.length} checks fail.`));
      for (const check of failing) {
        say(`  ${red('✗')} ${check.name}`);
        if (check.message) say(dim(indent(check.message, 6)));
      }
    }
  }

  if (!target.pass || broken.length) {
    writeConfig(dir, { ...config, checkCache: cache });
    say();
    if (target.pass) say(`Step ${step.number} passes on its own, but it is recorded only when every earlier step passes too.`);
    say(`Fix the first failing check and run the command again. The instructions: ${selfCommand(`next`)}`);
    return 1;
  }

  const git = gitInfo(dir);
  const now = new Date().toISOString();
  const totals = results.map((_, index) => results.slice(0, index + 1).reduce((sum, result) => sum + count(result), 0));
  const summaryOf = (candidate) => ({ checks: count(results[candidate.number - 1]), totalChecks: totals[candidate.number - 1], ...(git ?? {}) });
  const passed = { ...(config.passed ?? {}) };
  const history = Array.isArray(config.history) ? [...config.history] : [];
  for (const candidate of steps) {
    if (passed[candidate.id]) continue;
    passed[candidate.id] = now;
    history.push({ stepId: candidate.id, at: now, ...summaryOf(candidate) });
  }
  writeConfig(dir, { ...config, passed, history, checkCache: cache });

  // Report every step the server has not recorded yet, in order (the server keeps steps an unbroken run).
  const toReport = steps.filter((candidate) => !done.has(candidate.id));
  if (!toReport.length) toReport.push(step);
  let reported = null;
  let xpAwarded = 0;
  const recorded = [];
  for (const candidate of toReport) {
    reported = await api('POST', `/api/projects/${project.id}/steps/${candidate.id}/complete`, { summary: summaryOf(candidate) });
    if (reported?.status !== 200) break;
    xpAwarded += reported.data?.xpAwarded ?? 0;
    if (!reported.data?.alreadyComplete) recorded.push(candidate);
  }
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
  const alsoRecorded = recorded.filter((candidate) => candidate !== step);
  say(recorded.includes(step)
    ? `${green('✓')} Step ${step.number} complete${alsoRecorded.length ? ` (${stepRange(alsoRecorded)} recorded as well)` : ''}.${xpAwarded ? ` +${xpAwarded} XP` : ''}`
    : `${green('✓')} Step ${step.number} still passes (it was already recorded).`);
  if (git) say(dim(`  Recorded at commit ${git.commit}${git.dirty ? ' (with uncommitted changes: commit them so the build log matches)' : ''}.`));
  else say(dim('  Tip: commit after each step (git add -A, git commit) so the build log can show the commit.'));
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

/** The build log of one workspace: the server's record when it is reachable, else the history kept in the folder. */
async function commandLog(flags) {
  const { dir, config, project, remote } = await openWorkspace(flags);
  const local = new Map((Array.isArray(config.history) ? config.history : []).map((entry) => [entry.stepId, entry]));
  const fromServer = remote?.status === 200 && Array.isArray(remote.data?.steps);
  const entries = project.steps.flatMap((step) => {
    if (fromServer) {
      const known = remote.data.steps.find((entry) => entry.id === step.id && entry.done);
      if (!known) return [];
      return [{ number: step.number, title: step.title, completedAt: known.completedAt, ...(known.log ?? {}), skills: known.skills?.map((skill) => skill.title) }];
    }
    const kept = local.get(step.id) ?? (config.passed?.[step.id] ? { at: config.passed[step.id] } : null);
    return kept ? [{ number: step.number, title: step.title, completedAt: kept.at, ...kept }] : [];
  });
  const markdown = buildLogMarkdown([{ id: project.id, title: project.title, workspace: dir, stepsTotal: project.steps.length, entries }]);
  if (flags.out) {
    const file = path.resolve(invokedFrom(), flags.out);
    fs.writeFileSync(file, markdown);
    say(`${green('✓')} Wrote the build log of ${project.title} to ${file}`);
  } else say(markdown.trimEnd());
  if (!fromServer) say(dim(`\n(The BootForge server is not reachable at ${serverUrl()}; this log comes from the results kept in this folder.)`));
}

const HELP = `bf: build BootForge projects in your own editor.

  list                      show the projects
  init <projectId> [folder] copy a project's starter files (default folder: workspace/<projectId>)
  next [step]               print the instructions of the next step
  check [step]              run the checks of the next step (or a named one) and of every step before it,
                            and record the passes (unchanged steps are not re-run)
  status                    show which steps are done
  log [--out <file>]        print the build log (date, step, checks, commit) as Markdown, or write it to a file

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
      case 'log': await commandLog(flags); return 0;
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
