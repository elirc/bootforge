// Shared by the ship-it checks. Not a check itself (checks are named NN-<step>.test.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gitEnv, runGit, seedScenario } from './_scenarios.mjs';

export const workspace = process.env.BOOTFORGE_WORKSPACE;
if (!workspace) throw new Error('BOOTFORGE_WORKSPACE is not set. Run the checks through the bf tool.');

export const inWorkspace = (...parts) => path.join(workspace, ...parts);
export const checksDir = path.dirname(fileURLToPath(import.meta.url));

/** Fails with only `message` (no actual/expected diff) when the two values differ. */
export function same(actual, expected, message) {
  if (!isDeepStrictEqual(actual, expected)) assert.fail(message);
}

/** The text of a workspace file with LF line endings, or null when it does not exist. */
export function readFile(relative) {
  const target = inWorkspace(relative);
  return fs.existsSync(target) && fs.statSync(target).isFile() ? fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : null;
}

/** Imports a module from the learner's workspace, with an error that names the file. */
export async function load(relative) {
  const target = inWorkspace(relative);
  assert.ok(fs.existsSync(target), `${relative} does not exist in your project yet.`);
  try {
    return await import(pathToFileURL(target).href);
  } catch (error) {
    throw new Error(`${relative} could not be loaded: ${error.message}`);
  }
}

// ---- Temporary folders (outside the workspace, removed when the check file ends) ----

const temps = [];
after(() => { for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); });

/** Temporary files go under BOOTFORGE_SCRATCH when it is set, else the system temp folder; never into a repository. */
const scratchRoot = () => { const root = path.resolve(process.env.BOOTFORGE_SCRATCH || os.tmpdir()); fs.mkdirSync(root, { recursive: true }); return root; };

export function tempDir(label) {
  const dir = fs.mkdtempSync(path.join(scratchRoot(), `bf-ship-it-${label}-`));
  temps.push(dir);
  return dir;
}

/** An environment for child Node processes: the parent's, without the test runner's own variables. */
export function childEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  for (const [key, value] of Object.entries(extra)) if (value === undefined) delete env[key];
  return env;
}

// ---- Git scenarios ----

const references = new Map();
/** The commit hashes of a freshly seeded copy of scenario `name`: what the learner started from. */
export function reference(name) {
  if (!references.has(name)) references.set(name, seedScenario(name, path.join(tempDir(`ref-${name}`), name)));
  return references.get(name);
}

/** Git helpers bound to one repository. */
export function repoAt(dir, mode) {
  const git = (...args) => runGit(dir, args).stdout;
  const tryGit = (...args) => runGit(dir, args, { allowFail: true });
  const repo = {
    dir,
    mode,
    git,
    tryGit,
    /** The commit a ref or revision points to, or null. */
    rev: (spec) => {
      const result = tryGit('rev-parse', '--verify', '--quiet', `${spec}^{commit}`);
      return result.code === 0 ? result.stdout.trim() : null;
    },
    /** The text of `file` at revision `rev`, or null when it does not exist there. */
    show: (rev, file) => {
      const result = tryGit('show', `${rev}:${file}`);
      return result.code === 0 ? result.stdout : null;
    },
    /** Commits in `range` (oldest first) with their parents, message and changed files. */
    commits: (range) => {
      const out = git('log', '--reverse', '--no-renames', '--format=%x1e%H%x1f%P%x1f%s%x1f%b%x1f', '--name-status', range);
      return out.split('\x1e').slice(1).map((chunk) => {
        const [sha, parents, subject, body, rest] = chunk.split('\x1f');
        const files = rest.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
          const [status, ...names] = line.split('\t');
          return { status: status[0], path: names[names.length - 1] };
        });
        return { sha, parents: parents.split(' ').filter(Boolean), subject, body: body.trim(), files };
      });
    },
    /** `git status --porcelain` lines; untracked files are listed, ignored ones are not. */
    status: () => git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean),
    currentBranch: () => tryGit('symbolic-ref', '--quiet', '--short', 'HEAD').stdout.trim() || null,
    /** Is a merge, rebase, cherry-pick, revert or bisect still in progress? Names the first one found. */
    inProgress: () => {
      const gitDir = path.resolve(dir, git('rev-parse', '--git-dir').trim());
      const markers = { MERGE_HEAD: 'a merge', 'rebase-merge': 'a rebase', 'rebase-apply': 'a rebase', CHERRY_PICK_HEAD: 'a cherry-pick', REVERT_HEAD: 'a revert', BISECT_START: 'a bisect' };
      for (const [file, what] of Object.entries(markers)) if (fs.existsSync(path.join(gitDir, file))) return what;
      return null;
    },
    /** Runs the repository's tests as they are at revision `rev`, in a separate folder. */
    testsAt: (rev) => runTestsIn(extractTree(dir, rev)),
    /** The files of revision `rev`, written into a new temporary folder. Returns that folder. */
    treeAt: (rev) => extractTree(dir, rev),
  };
  return repo;
}

/** Writes the files of `rev` into a new temporary folder (git archive + a small tar reader). */
export function extractTree(dir, rev) {
  const result = spawnSync('git', ['archive', '--format=tar', rev], { cwd: dir, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: gitEnv({ GIT_CEILING_DIRECTORIES: path.dirname(path.resolve(dir)) }) });
  if (result.status !== 0) throw new Error(`git archive ${rev} failed: ${String(result.stderr).trim()}`);
  const tar = result.stdout;
  const target = tempDir('tree');
  let longName = null;
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start, length) => header.subarray(start, start + length).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const type = field(156, 1) || '0';
    const body = tar.subarray(offset + 512, offset + 512 + size);
    offset += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { longName = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))?.[1] ?? null; continue; }
    if (type === 'g') continue;
    const prefix = field(345, 155);
    const name = longName ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100));
    longName = null;
    const file = path.join(target, name);
    if (type === '5') fs.mkdirSync(file, { recursive: true });
    else if (type === '0') { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); }
  }
  return target;
}

/** Runs `node --test "test/**\/*.test.js"` in `cwd`. Returns { ok, summary }. */
export function runTestsIn(cwd, env = {}) {
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'test/**/*.test.js'], { cwd, env: childEnv(env), encoding: 'utf8', timeout: 120_000, windowsHide: true });
  const output = `${result.stdout ?? ''}`;
  const failed = [...output.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((match) => match[1]).filter((name) => !/\.test\.js$/.test(name));
  const count = (name) => Number(new RegExp(`^# ${name} (\\d+)$`, 'm').exec(output)?.[1] ?? 0);
  return { ok: result.status === 0 && count('pass') > 0, pass: count('pass'), fail: count('fail'), failed: [...new Set(failed)] };
}

/** A drill is the optional scripted form of a scenario: drills/<name>.mjs exports a function that gets these tools. */
function drillKit(dir) {
  const target = (file) => path.join(dir, file);
  return {
    dir,
    git: (...args) => runGit(dir, args).stdout,
    tryGit: (...args) => runGit(dir, args, { allowFail: true }),
    read: (file) => fs.readFileSync(target(file), 'utf8'),
    write: (file, text) => { fs.mkdirSync(path.dirname(target(file)), { recursive: true }); fs.writeFileSync(target(file), text); },
    remove: (file) => fs.rmSync(target(file), { recursive: true, force: true }),
    node: process.execPath,
  };
}

/**
 * The repository a scenario check inspects:
 *   scenarios/<name>/   the copy you seeded with `npm run scenario -- <name>` and worked in by hand; or
 *   drills/<name>.mjs   a script; the check seeds a fresh copy in a temporary folder and runs it there.
 */
export async function scenario(name) {
  const byHand = inWorkspace('scenarios', name);
  if (fs.existsSync(path.join(byHand, '.git'))) return repoAt(byHand, 'by hand');
  const drill = inWorkspace('drills', `${name}.mjs`);
  if (fs.existsSync(drill)) {
    const dir = path.join(tempDir(`drill-${name}`), name);
    seedScenario(name, dir);
    const { default: run } = await import(pathToFileURL(drill).href);
    assert.equal(typeof run, 'function', `drills/${name}.mjs must export a default function.`);
    try {
      await run(drillKit(dir));
    } catch (error) {
      assert.fail(`drills/${name}.mjs failed: ${error.message}`);
    }
    return repoAt(dir, 'drill');
  }
  assert.fail(`There is no scenarios/${name} repository yet. Create it from your project folder with: npm run scenario -- ${name}`);
}

const ENOUGH = /^(wip|fix|fixes|fixed|update|updates|changes|stuff|misc|tmp|temp|test|asdf|commit|more|done|work)\.?$/i;

/** Problems with one commit subject line, as sentences. */
export function subjectProblems(subject) {
  const problems = [];
  if (!subject.trim()) problems.push('it is empty');
  if (subject.length > 72) problems.push(`it is ${subject.length} characters long; keep it to 72 so it fits in one line of git log`);
  if (/\.$/.test(subject)) problems.push('it ends with a period');
  if (ENOUGH.test(subject.trim()) || subject.trim().split(/\s+/).length < 2) problems.push('it does not say what changed; a reader of git log needs at least a verb and an object, like "Round discounts to whole cents"');
  if (/^(fixup|squash|amend)!/.test(subject)) problems.push('it is a fixup commit that was never squashed');
  return problems;
}

// ---- Running the service ----

/** A port nobody is listening on right now. */
export async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const bridge = pathToFileURL(path.join(checksDir, '_sigterm-bridge.mjs')).href;

/**
 * Starts `node src/server.js` in the workspace. On Windows a process cannot receive a real SIGTERM,
 * so the check loads a tiny bridge that turns a message from the check into process.emit('SIGTERM').
 */
export function spawnServer(env = {}) {
  const windows = process.platform === 'win32';
  const args = ['--disable-warning=ExperimentalWarning', ...(windows ? ['--import', bridge] : []), 'src/server.js'];
  const child = spawn(process.execPath, args, { cwd: workspace, env: childEnv({ DATABASE_FILE: ':memory:', ...env }), stdio: ['ignore', 'pipe', 'pipe', ...(windows ? ['ipc'] : [])], windowsHide: true });
  const state = { stdout: '', stderr: '', exit: null };
  child.stdout.setEncoding('utf8').on('data', (chunk) => { state.stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { state.stderr += chunk; });
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => { state.exit = { code, signal }; resolve(state.exit); }));
  after(() => { if (!state.exit) child.kill('SIGKILL'); });
  return {
    child,
    get stdout() { return state.stdout.replace(/\r\n/g, '\n'); },
    get stderr() { return state.stderr.replace(/\r\n/g, '\n'); },
    get output() { return `${this.stdout}${this.stderr}`; },
    /** stdout split into lines, each parsed as JSON (null for a line that is not JSON). */
    lines() { return this.stdout.split('\n').filter((line) => line.trim()).map((line) => { try { return { text: line, json: JSON.parse(line) }; } catch { return { text: line, json: null }; } }); },
    /** Resolves to { code, signal }, or null when the process is still running after `ms`. */
    waitForExit: (ms) => Promise.race([exited, sleep(ms).then(() => null)]),
    sigterm() {
      if (state.exit) return;
      if (windows) child.send('SIGTERM'); else child.kill('SIGTERM');
    },
    kill() { if (!state.exit) child.kill('SIGKILL'); },
    get exit() { return state.exit; },
  };
}

/** Polls `url` until it answers (any status) or `ms` pass. Returns the response or null. */
export async function waitForHttp(url, ms, server) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (server?.exit) return null;
    try {
      return await fetch(url, { signal: AbortSignal.timeout(1000) });
    } catch { await sleep(100); }
  }
  return null;
}

/** The last few lines a process printed, for failure messages. */
export const tail = (text, lines = 8) => text.trim().split('\n').slice(-lines).join('\n') || '(nothing)';

/** Reads and parses package.json, failing with a readable message. */
export function packageJson() {
  const text = readFile('package.json');
  assert.ok(text !== null, 'package.json is missing.');
  try { return JSON.parse(text); } catch (error) { assert.fail(`package.json is not valid JSON: ${error.message}`); }
}
