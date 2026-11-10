import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bf = path.join(repo, 'tools', 'bf.mjs');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-projects-test-'));
const projectsRoot = path.join(scratch, 'projects');

/** A small project: step N passes once the workspace has stepN.txt. */
function writeProject(id, extra = {}) {
  const dir = path.join(projectsRoot, id);
  const steps = [{ id: 'one', title: 'First step', xp: 10 }, { id: 'two', title: 'Second step', xp: 20 }, { id: 'three', title: 'Third step', xp: 30 }];
  for (const folder of ['starter', 'steps', 'checks']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ id, title: `Project ${id}`, summary: 'A fixture project.', prerequisites: ['no-such-course'], steps, ...extra }));
  fs.writeFileSync(path.join(dir, 'starter', 'README.md'), 'starter\n');
  steps.forEach((step, index) => {
    const slug = `0${index + 1}-${step.id}`;
    fs.writeFileSync(path.join(dir, 'steps', `${slug}.md`), `## Goal\n\nCreate step${index + 1}.txt.\n`);
    fs.writeFileSync(path.join(dir, 'checks', `${slug}.test.mjs`), [
      "import { test } from 'node:test';",
      "import assert from 'node:assert/strict';",
      "import fs from 'node:fs';",
      "import path from 'node:path';",
      `test('step${index + 1}.txt exists', () => { assert.ok(fs.existsSync(path.join(process.env.BOOTFORGE_WORKSPACE, 'step${index + 1}.txt')), 'Create step${index + 1}.txt in the project folder.'); });`,
      "test('the workspace has the starter README', () => { assert.ok(fs.existsSync(path.join(process.env.BOOTFORGE_WORKSPACE, 'README.md'))); });",
    ].join('\n'));
  });
}
writeProject('demo');
writeProject('unfinished', { draft: true });

const saved = { data: process.env.BOOTFORGE_DATA, projects: process.env.BOOTFORGE_PROJECTS };
let database;
let server;
let base;
let removeWorkspace;

const call = async (method, url, body) => {
  const res = await fetch(base + url, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  return { status: res.status, body: await res.json() };
};
const totalXp = () => database.db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_events').get().xp;

/** Runs the CLI without blocking this process, which is also serving the API the CLI reports to. */
function runBf(args, { cwd = scratch, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bf, ...args], { cwd, env: { ...process.env, INIT_CWD: '', NO_COLOR: '1', BOOTFORGE_URL: base, BOOTFORGE_PROJECTS: projectsRoot, ...env } });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });
}

beforeAll(async () => {
  process.env.BOOTFORGE_DATA = path.join(scratch, 'data');
  process.env.BOOTFORGE_PROJECTS = projectsRoot;
  database = await import('../server/db.ts');
  const { registerProjects } = await import('../server/projects.ts');
  ({ removeWorkspace } = await import('../tools/bf.mjs'));
  const { default: express } = await import('express');
  const app = express();
  app.use(express.json());
  registerProjects(app);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}, 120000);

afterAll(async () => {
  server?.closeAllConnections();
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
  database?.db.close();
  for (const [key, value] of [['BOOTFORGE_DATA', saved.data], ['BOOTFORGE_PROJECTS', saved.projects]]) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  fs.rmSync(scratch, { recursive: true, force: true });
});

beforeEach(() => {
  database.db.exec('DELETE FROM project_steps; DELETE FROM project_workspaces; DELETE FROM xp_events;');
});

describe('project endpoints', () => {
  it('lists projects with step status and XP, and leaves drafts out', async () => {
    const { status, body } = await call('GET', '/api/projects');
    expect(status).toBe(200);
    expect(body.map((project) => project.id)).toEqual(['demo']);
    expect(body[0]).toMatchObject({ title: 'Project demo', stepsTotal: 3, stepsDone: 0, xpTotal: 60, xpEarned: 0, complete: false, currentStepId: 'one', workspace: null, prerequisites: [] });
    expect(body[0].steps.map((step) => step.state)).toEqual(['current', 'locked', 'locked']);
    expect((await call('GET', '/api/projects/unfinished')).status).toBe(404);
  });

  it('returns the step Markdown and the commands with the project', async () => {
    const { body } = await call('GET', '/api/projects/demo');
    expect(body.steps[1]).toMatchObject({ id: 'two', number: 2, xp: 20, done: false, markdown: '## Goal\n\nCreate step2.txt.\n', lessons: [] });
    expect(body.commands.init).toBe('npm run bf -- init demo');
    expect(body.commands.check).toContain('bf.mjs" check');
  });

  it('completes steps in order and rejects a step whose predecessor is open', async () => {
    const early = await call('POST', '/api/projects/demo/steps/two/complete', {});
    expect(early.status).toBe(409);
    expect(early.body.error).toContain('First step');
    expect(totalXp()).toBe(0);

    const first = await call('POST', '/api/projects/demo/steps/one/complete', { summary: { checks: 2 } });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ xpAwarded: 10, alreadyComplete: false, stepsDone: 1, xpEarned: 10, currentStepId: 'two' });
    expect(first.body.steps.map((step) => step.state)).toEqual(['done', 'current', 'locked']);
    expect((await call('POST', '/api/projects/demo/steps/two/complete', {})).body.xpAwarded).toBe(20);
    const last = await call('POST', '/api/projects/demo/steps/three/complete', {});
    expect(last.body).toMatchObject({ complete: true, stepsDone: 3, xpEarned: 60, currentStepId: null });
    expect(database.db.prepare("SELECT exercise_id, xp FROM xp_events ORDER BY id").all()).toEqual([
      { exercise_id: 'project:demo/one', xp: 10 }, { exercise_id: 'project:demo/two', xp: 20 }, { exercise_id: 'project:demo/three', xp: 30 },
    ]);
    expect(database.stats().totalXp).toBe(60);
  });

  it('awards XP once however often a step is reported', async () => {
    await call('POST', '/api/projects/demo/steps/one/complete', {});
    const again = await call('POST', '/api/projects/demo/steps/one/complete', {});
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ xpAwarded: 0, alreadyComplete: true, stepsDone: 1 });
    expect(totalXp()).toBe(10);
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM project_steps').get().n).toBe(1);
  });

  it('undo clears the step, every later step and their XP', async () => {
    for (const step of ['one', 'two', 'three']) await call('POST', `/api/projects/demo/steps/${step}/complete`, {});
    const undone = await call('DELETE', '/api/projects/demo/steps/two');
    expect(undone.status).toBe(200);
    expect(undone.body.steps.map((step) => step.state)).toEqual(['done', 'current', 'locked']);
    expect(totalXp()).toBe(10);
    expect((await call('POST', '/api/projects/demo/steps/three/complete', {})).status).toBe(409);
    expect((await call('POST', '/api/projects/demo/steps/two/complete', {})).body.xpAwarded).toBe(20);
    expect(totalXp()).toBe(30);
  });

  it('validates project ids, step ids and the workspace path', async () => {
    expect((await call('GET', '/api/projects/nope')).status).toBe(404);
    expect((await call('GET', '/api/projects/..%2F..%2Fpackage')).status).toBe(404);
    expect((await call('POST', '/api/projects/demo/steps/nope/complete', {})).status).toBe(404);
    expect((await call('DELETE', '/api/projects/nope/steps/one')).status).toBe(404);
    expect((await call('POST', '/api/projects/demo/workspace', { path: 'relative/folder' })).status).toBe(400);
    expect((await call('POST', '/api/projects/demo/workspace', {})).status).toBe(400);
    const folder = path.join(scratch, 'somewhere');
    expect((await call('POST', '/api/projects/demo/workspace', { path: folder })).body).toEqual({ workspace: folder });
    expect((await call('GET', '/api/projects/demo')).body.workspace).toBe(folder);
  });
});

describe('bf CLI', () => {
  it('init, a failing check, a passing check and the report to the server', async () => {
    const workspace = path.join(scratch, 'my demo');
    const init = await runBf(['init', 'demo', workspace]);
    expect(init.output).toContain('Created Project demo');
    expect(init.code).toBe(0);
    expect(init.output).toContain('bf.mjs" check');
    expect(JSON.parse(fs.readFileSync(path.join(workspace, '.bootforge.json'), 'utf8'))).toEqual({ projectId: 'demo', repo });
    expect(fs.existsSync(path.join(workspace, 'README.md'))).toBe(true);
    expect((await call('GET', '/api/projects/demo')).body.workspace).toBe(workspace);

    const again = await runBf(['init', 'demo', workspace]);
    expect(again.code).toBe(2);
    expect(again.output).toContain('already exists and is not empty');

    const failing = await runBf(['check'], { cwd: workspace });
    expect(failing.output).toContain('✗ step1.txt exists');
    expect(failing.output).toContain('Create step1.txt in the project folder.');
    expect(failing.output).toContain('✓ the workspace has the starter README');
    expect(failing.output).toContain('1 of 2 checks passed.');
    expect(failing.code).toBe(1);
    expect((await call('GET', '/api/projects/demo')).body.stepsDone).toBe(0);

    fs.writeFileSync(path.join(workspace, 'step1.txt'), 'done');
    const passing = await runBf(['check'], { cwd: workspace });
    expect(passing.output).toContain('Step 1 complete. +10 XP');
    expect(passing.output).toContain('Next: step 2, Second step');
    expect(passing.code).toBe(0);
    expect((await call('GET', '/api/projects/demo')).body).toMatchObject({ stepsDone: 1, xpEarned: 10 });

    // Out of order: step 3 passes locally but the server holds the line.
    fs.writeFileSync(path.join(workspace, 'step3.txt'), 'done');
    const early = await runBf(['check', 'three'], { cwd: workspace });
    expect(early.output).toContain('not recorded');
    expect((await call('GET', '/api/projects/demo')).body.stepsDone).toBe(1);

    const next = await runBf(['next'], { cwd: workspace });
    expect(next.output).toContain('Step 2 of 3: Second step');
    expect(next.output).toContain('Create step2.txt.');
    const status = await runBf(['status'], { cwd: workspace });
    expect(status.output).toContain('1 of 3 steps done.');
    removeWorkspace(workspace);
  }, 120000);

  it('keeps a local result and says so plainly when the server is down', async () => {
    const workspace = path.join(scratch, 'offline');
    const down = { BOOTFORGE_URL: 'http://127.0.0.1:9' };
    expect((await runBf(['init', 'demo', workspace], { env: down })).code).toBe(0);
    fs.writeFileSync(path.join(workspace, 'step1.txt'), 'done');
    const offline = await runBf(['check'], { cwd: workspace, env: down });
    expect(offline.output).toContain('Step 1 passes on your machine.');
    expect(offline.output).toContain('is not reachable at http://127.0.0.1:9');
    expect(offline.output).toContain('run the same command again');
    expect(Object.keys(JSON.parse(fs.readFileSync(path.join(workspace, '.bootforge.json'), 'utf8')).passed)).toEqual(['one']);
    // Offline, the next step is the first one without a local pass.
    expect((await runBf(['next'], { cwd: workspace, env: down })).output).toContain('Step 2 of 3');
    // Back online, the same command records the step.
    const online = await runBf(['check'], { cwd: workspace });
    expect(online.output).toContain('Step 1 complete. +10 XP');
    removeWorkspace(workspace);
  }, 120000);

  it('the real task-api starter fails its first check with readable output', async () => {
    const workspace = path.join(scratch, 'task-api');
    const real = { BOOTFORGE_PROJECTS: '', BOOTFORGE_URL: 'http://127.0.0.1:9' };
    const init = await runBf(['init', 'task-api', workspace], { env: real });
    expect(init.output).toContain('Created Task tracker API');
    const check = await runBf(['check'], { cwd: workspace, env: real });
    expect(check.output).toContain('Step 1 of 10: App factory and a health route');
    expect(check.output).toContain('✗ GET /health answers 200');
    expect(check.output).toContain('GET /health should answer 200 but answered 404');
    expect(check.code).toBe(1);
    removeWorkspace(workspace);
  }, 180000);
});
