import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bf = path.join(repo, 'tools', 'bf.mjs');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-projects-test-'));
const projectsRoot = path.join(scratch, 'projects');
// Git in these tests never reads the user's global or system config and never walks above the scratch folder.
const emptyGitConfig = path.join(scratch, 'empty.gitconfig');
fs.writeFileSync(emptyGitConfig, '');
const gitEnv = { GIT_CONFIG_GLOBAL: emptyGitConfig, GIT_CONFIG_NOSYSTEM: '1', GIT_CEILING_DIRECTORIES: scratch };

/** A small project: step N passes once the workspace has stepN.txt. */
function writeProject(id, extra = {}) {
  const dir = path.join(projectsRoot, id);
  // Step one links to a real lesson, so a pass records evidence for its module (express-api/handlers).
  const steps = [{ id: 'one', title: 'First step', xp: 10, lessons: ['/lesson/express-api/handlers/handler-basics'], skills: ['no-such-skill'], keyIdeas: ['express-api/handlers/one-idea', 'sql-data/queries/another-idea'] }, { id: 'two', title: 'Second step', xp: 20 }, { id: 'three', title: 'Third step', xp: 30 }];
  for (const folder of ['starter', 'steps', 'checks']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ id, title: `Project ${id}`, summary: 'A fixture project.', prerequisites: ['no-such-course'], steps, ...extra }));
  fs.writeFileSync(path.join(dir, 'starter', 'README.md'), 'starter\n');
  // Like every real starter. Without it `git add -A` walks the node_modules link into BootForge's packages (RE-03).
  fs.writeFileSync(path.join(dir, 'starter', '.gitignore'), 'node_modules\n.bootforge.json\n');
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
writeProject('demo', { unlockAfter: ['express-api'] });
writeProject('unfinished', { draft: true });
// Alphabetically last, but it unlocks earlier on the path (after course 1), so the list shows it first.
writeProject('zeta-first', { unlockAfter: ['js-fundamentals'] });

const saved = { data: process.env.BOOTFORGE_DATA, projects: process.env.BOOTFORGE_PROJECTS };
let database;
let server;
let base;
let removeWorkspace;
let projectsModule;
let bfModule;
let getCourse;

const call = async (method, url, body) => {
  const res = await fetch(base + url, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  return { status: res.status, body: await res.json() };
};
const totalXp = () => database.db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_events').get().xp;

/** Runs the CLI without blocking this process, which is also serving the API the CLI reports to. */
function runBf(args, { cwd = scratch, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bf, ...args], { cwd, env: { ...process.env, ...gitEnv, INIT_CWD: '', NO_COLOR: '1', BOOTFORGE_URL: base, BOOTFORGE_PROJECTS: projectsRoot, ...env } });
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
  projectsModule = await import('../server/projects.ts');
  const { registerProjects } = projectsModule;
  bfModule = await import('../tools/bf.mjs');
  ({ removeWorkspace } = bfModule);
  const content = await import('../server/content.ts');
  // The real courses: step skills and the unlockAfter gate are resolved against them.
  content.loadContent();
  ({ getCourse } = content);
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
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

beforeEach(() => {
  database.db.exec('DELETE FROM project_steps; DELETE FROM project_workspaces; DELETE FROM xp_events; DELETE FROM project_evidence;');
});

describe('project endpoints', () => {
  it('lists projects with step status and XP, and leaves drafts out', async () => {
    const { status, body } = await call('GET', '/api/projects');
    expect(status).toBe(200);
    // Path order (where each unlocks), not folder order.
    expect(body.map((project) => project.id)).toEqual(['zeta-first', 'demo']);
    const demo = body[1];
    expect(demo).toMatchObject({ title: 'Project demo', order: 2, stepsTotal: 3, stepsDone: 0, xpTotal: 60, xpEarned: 0, complete: false, currentStepId: 'one', workspace: null, prerequisites: [] });
    expect(demo.steps.map((step) => step.state)).toEqual(['current', 'locked', 'locked']);
    expect(demo.steps[0].keyIdeas).toEqual(['express-api/handlers/one-idea', 'sql-data/queries/another-idea']);
    expect(demo.steps[1].keyIdeas).toEqual([]);
    expect((await call('GET', '/api/projects/unfinished')).status).toBe(404);
  });

  it('shows a project as locked until its unlockAfter courses are done, and open once started', async () => {
    const lockOf = async () => (await call('GET', '/api/projects')).body.find((project) => project.id === 'demo').locked;
    const course = getCourse('express-api');
    expect(await lockOf()).toEqual({ after: ['express-api'], courses: [{ id: 'express-api', title: course.title }] });
    // Still openable: the detail answers and carries the same lock.
    expect((await call('GET', '/api/projects/demo')).body.locked).toMatchObject({ after: ['express-api'] });
    // Tested out of every lesson of the course: open.
    for (const mod of course.modules) for (const lesson of mod.lessons) database.setLessonKnown(`${course.id}/${mod.id}/${lesson.id}`, true);
    try {
      expect(await lockOf()).toBeNull();
    } finally {
      database.db.exec('DELETE FROM lesson_status');
    }
    expect(await lockOf()).not.toBeNull();
    // A started project is never shown as locked.
    await call('POST', '/api/projects/demo/steps/one/complete', {});
    expect(await lockOf()).toBeNull();
  });

  it('calls onStepPassed once per new pass with the step key ideas, never on repeats or undo', async () => {
    const events = [];
    const listener = (event) => events.push(event);
    const failing = () => { throw new Error('a broken listener'); };
    const before = projectsModule.onStepPassed.length;
    projectsModule.onStepPassed.push(failing, listener);
    try {
      expect((await call('POST', '/api/projects/demo/steps/one/complete', {})).status).toBe(200);
      await call('POST', '/api/projects/demo/steps/one/complete', {});
      await call('POST', '/api/projects/demo/steps/two/complete', {});
      await call('DELETE', '/api/projects/demo/steps/one');
    } finally {
      projectsModule.onStepPassed.splice(projectsModule.onStepPassed.indexOf(failing), 2);
    }
    expect(events.map(({ projectId, stepId, keyIdeas }) => ({ projectId, stepId, keyIdeas }))).toEqual([
      { projectId: 'demo', stepId: 'one', keyIdeas: ['express-api/handlers/one-idea', 'sql-data/queries/another-idea'] },
      { projectId: 'demo', stepId: 'two', keyIdeas: [] },
    ]);
    expect(events[0].at).toBeInstanceOf(Date);
    expect(projectsModule.onStepPassed).toHaveLength(before);
  });

  it('returns the step Markdown and the commands with the project', async () => {
    const { body } = await call('GET', '/api/projects/demo');
    expect(body.steps[1]).toMatchObject({ id: 'two', number: 2, xp: 20, done: false, markdown: '## Goal\n\nCreate step2.txt.\n', lessons: [], skills: [] });
    expect(body.steps[0].skills.map((skill) => skill.id)).toEqual(['express-api/handlers']);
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

    // Out of order: step 3 passes on its own, but bf also runs step 2, which does not pass yet.
    fs.writeFileSync(path.join(workspace, 'step3.txt'), 'done');
    const early = await runBf(['check', 'three'], { cwd: workspace });
    expect(early.output).toContain('Step 2 (Second step) does not pass yet');
    expect(early.output).toContain('recorded only when every earlier step passes too');
    expect(early.code).toBe(1);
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
    // The step count follows the project (pj2 added a step 11 in wave 15).
    const total = bfModule.readProject('task-api', path.join(repo, 'content', 'projects')).steps.length;
    expect(check.output).toContain(`Step 1 of ${total}: App factory and a health route`);
    expect(check.output).toContain('✗ GET /health answers 200');
    expect(check.output).toContain('GET /health should answer 200 but answered 404');
    expect(check.code).toBe(1);
    removeWorkspace(workspace);
  }, 180000);
});

describe('cumulative checks, cache and build log (bf)', () => {
  const hasGit = spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0;
  const git = (cwd, ...args) => {
    const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', timeout: 30000, windowsHide: true, env: { ...process.env, ...gitEnv } });
    if (result.error) throw new Error(`git ${args.join(' ')} in ${cwd} failed or took longer than 30 s: ${result.error.message}`);
    return result;
  };

  it('re-runs earlier steps, reports a regression, records missing earlier steps and skips unchanged ones', async () => {
    const workspace = path.join(scratch, 'cumulative');
    expect((await runBf(['init', 'demo', workspace])).code).toBe(0);
    fs.writeFileSync(path.join(workspace, 'step1.txt'), 'done');
    fs.writeFileSync(path.join(workspace, 'step2.txt'), 'done');

    // Step 2 named directly while the server has nothing: both steps pass, both are recorded in order.
    const both = await runBf(['check', 'two'], { cwd: workspace });
    expect(both.output).toContain('Every earlier step still passes (step 1, 2 checks).');
    expect(both.output).toContain('Step 2 complete (step 1 recorded as well). +30 XP');
    expect(both.code).toBe(0);
    expect((await call('GET', '/api/projects/demo')).body.stepsDone).toBe(2);

    // Nothing changed: the same check is answered from the cache.
    const again = await runBf(['check', 'two'], { cwd: workspace });
    expect(again.output).toContain('passes (nothing changed since its last check: 2 checks)');
    expect(again.output).toContain('unchanged since the last check, not re-run');
    expect(again.output).toContain('still passes (it was already recorded)');

    // Breaking step 1 while working on step 3 is a regression; step 3 is not recorded.
    fs.rmSync(path.join(workspace, 'step1.txt'));
    fs.writeFileSync(path.join(workspace, 'step3.txt'), 'done');
    const broken = await runBf(['check'], { cwd: workspace });
    expect(broken.output).toContain('Regression in step 1 (First step): it passed before, and now 1 of 2 checks fail.');
    expect(broken.output).toContain('Create step1.txt in the project folder.');
    expect(broken.output).toContain('Step 3 passes on its own');
    expect(broken.code).toBe(1);
    expect((await call('GET', '/api/projects/demo')).body.stepsDone).toBe(2);
    removeWorkspace(workspace);
  }, 180000);

  it('records the commit with the pass and prints the build log', async () => {
    const workspace = path.join(scratch, 'logged');
    expect((await runBf(['init', 'demo', workspace])).code).toBe(0);
    fs.writeFileSync(path.join(workspace, 'step1.txt'), 'done');
    let commit = null;
    if (hasGit) {
      git(workspace, 'add', '-A');
      git(workspace, 'commit', '-q', '-m', 'Add step 1');
      commit = git(workspace, 'rev-parse', '--short=10', 'HEAD').stdout.trim();
    }
    const passed = await runBf(['check'], { cwd: workspace });
    expect(passed.output).toContain('Step 1 complete. +10 XP');
    if (commit) expect(passed.output).toContain(`Recorded at commit ${commit}`);
    const detail = (await call('GET', '/api/projects/demo')).body;
    expect(detail.steps[0].log).toMatchObject({ checks: 2, totalChecks: 2, ...(commit ? { commit, subject: 'Add step 1', dirty: false } : {}) });

    const log = await runBf(['log'], { cwd: workspace });
    expect(log.output).toContain('# Build log');
    expect(log.output).toContain('## Project demo (`demo`)');
    expect(log.output).toContain('| 1. First step | 2 |');
    if (commit) expect(log.output).toContain(`\`${commit}\` Add step 1`);
    const out = path.join(workspace, 'log.md');
    expect((await runBf(['log', '--out', out], { cwd: workspace })).output).toContain('Wrote the build log');
    expect(fs.readFileSync(out, 'utf8')).toContain('1. First step');

    // The local history also works without the server.
    const offline = await runBf(['log'], { cwd: workspace, env: { BOOTFORGE_URL: 'http://127.0.0.1:9' } });
    expect(offline.output).toContain('1. First step');
    expect(offline.output).toContain('comes from the results kept in this folder');
    removeWorkspace(workspace);
  }, 180000);
});

describe('projects on the path, evidence and the build log (server)', () => {
  it('nextProjectStep waits for the unlockAfter courses, then follows the project', async () => {
    const { nextProjectStep } = projectsModule;
    expect(nextProjectStep(new Map(), new Set())).toBeNull();

    const course = getCourse('express-api');
    const core = course.modules.flatMap((mod) => mod.lessons.flatMap((lesson) => lesson.exercises.filter((ex) => ex.tier === 'core')));
    expect(core.length).toBeGreaterThan(0);
    const solved = new Map(core.map((ex) => [ex.id, { status: 'solved' }]));
    const offered = nextProjectStep(solved, new Set());
    expect(offered).toMatchObject({ projectId: 'demo', title: 'Project demo', step: { id: 'one', number: 1, title: 'First step', xp: 10, total: 3 }, url: '/projects/demo' });
    expect(offered.why).toContain(course.title);

    // Tested-out lessons count as finished too.
    const known = new Set(course.modules.flatMap((mod) => mod.lessons.map((lesson) => `${course.id}/${mod.id}/${lesson.id}`)));
    expect(nextProjectStep(new Map(), known)?.projectId).toBe('demo');

    // One unsolved core exercise keeps the project closed.
    solved.delete(core[0].id);
    expect(nextProjectStep(solved, new Set())).toBeNull();

    // A project in progress is offered whatever the courses say.
    await call('POST', '/api/projects/demo/steps/one/complete', {});
    const current = nextProjectStep(new Map(), new Set());
    expect(current).toMatchObject({ projectId: 'demo', step: { id: 'two', number: 2 } });
    expect(current.why).toBe('You are on step 2 of 3 of Project demo.');
    expect((await call('GET', '/api/projects/next')).body.next).toMatchObject({ projectId: 'demo', step: { id: 'two' } });

    for (const step of ['two', 'three']) await call('POST', `/api/projects/demo/steps/${step}/complete`, {});
    expect(nextProjectStep(solved, new Set())).toBeNull();
  });

  it('a passed step records evidence for its skills, and undo removes it', async () => {
    await call('POST', '/api/projects/demo/steps/one/complete', { summary: { checks: 2, totalChecks: 2, commit: 'abc1234def', subject: 'Add step 1', dirty: false, extra: 'dropped' } });
    const rows = database.db.prepare('SELECT skill_id, title, artifact, note FROM project_evidence').all();
    expect(rows).toEqual([{ skill_id: 'express-api/handlers', title: 'Project demo, step 1: First step', artifact: 'project:demo/one', note: '2 checks passed in steps 1-1 (bf check), commit abc1234def.' }]);
    // The existing evidence reader (Progress page) sees it without changes.
    expect(database.allProjectEvidence().map((item) => item.skillId)).toEqual(['express-api/handlers']);
    expect((await call('GET', '/api/projects/evidence')).body).toEqual([expect.objectContaining({ projectId: 'demo', stepId: 'one', skillId: 'express-api/handlers' })]);
    // Repeated reports neither duplicate the evidence nor overwrite the first log.
    await call('POST', '/api/projects/demo/steps/one/complete', { summary: { checks: 9 } });
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM project_evidence').get().n).toBe(1);
    expect((await call('GET', '/api/projects/demo')).body.steps[0].log).toEqual({ checks: 2, totalChecks: 2, commit: 'abc1234def', subject: 'Add step 1', dirty: false });
    // A manual entry is left alone by undo.
    database.addProjectEvidence('sql-data/queries', 'My own app', 'https://example.com', 'Wrote the queries.');
    await call('DELETE', '/api/projects/demo/steps/one');
    expect(database.db.prepare('SELECT artifact FROM project_evidence').all()).toEqual([{ artifact: 'https://example.com' }]);
  });

  it('serves the build log as Markdown', async () => {
    const empty = await fetch(`${base}/api/projects/log`);
    expect(empty.headers.get('content-type')).toContain('text/markdown');
    expect(await empty.text()).toContain('No project steps are complete yet.');
    await call('POST', '/api/projects/demo/steps/one/complete', { summary: { checks: 2, totalChecks: 2, commit: 'abc1234def', subject: 'Add | step 1' } });
    await call('POST', '/api/projects/demo/steps/two/complete', { summary: { checks: 2, totalChecks: 4 } });
    const text = await (await fetch(`${base}/api/projects/log?project=demo`)).text();
    expect(text).toContain('## Project demo (`demo`)');
    expect(text).toContain('2 of 3 steps done.');
    expect(text).toMatch(/\| \d{4}-\d\d-\d\d \| 1\. First step \| 2 \| `abc1234def` Add \\\| step 1 \|/);
    expect(text).toContain('| 2. Second step | 2 (4 in steps 1-2) |  |');
    expect(text).toContain('Skills shown: Building APIs (Express Patterns): ');
    expect((await fetch(`${base}/api/projects/log?project=nope`)).status).toBe(404);
  });
});

describe('mutation helpers (bf)', () => {
  it('applyPatch replaces exactly one occurrence, across line endings, and refuses otherwise', () => {
    const dir = fs.mkdtempSync(path.join(scratch, 'patch-'));
    fs.writeFileSync(path.join(dir, 'a.js'), 'one\r\ntwo\r\n');
    bfModule.applyPatch(dir, { file: 'a.js', find: 'one\ntwo', replace: 'three' });
    expect(fs.readFileSync(path.join(dir, 'a.js'), 'utf8')).toBe('three\n');
    expect(() => bfModule.applyPatch(dir, { file: 'a.js', find: 'missing', replace: '' })).toThrow(/out of date/);
  });

  it('mapLimit keeps the order and the limit; runTestSuite reports passes and failures', async () => {
    let running = 0;
    let peak = 0;
    const out = await bfModule.mapLimit([30, 10, 20, 5], 2, async (ms, index) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, ms)); running--; return index; });
    expect(out).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
    const dir = fs.mkdtempSync(path.join(scratch, 'suite-'));
    fs.writeFileSync(path.join(dir, 'a.test.mjs'), "import { test } from 'node:test';\nimport assert from 'node:assert';\ntest('fine', () => {});\ntest('broken', () => assert.equal(1, 2));\n");
    const run = await bfModule.runTestSuite(dir, ['a.test.mjs']);
    expect(run).toMatchObject({ ok: false, timedOut: false, pass: 1, fail: 1, failed: ['broken'] });
  }, 60000);
});

describe('git safety and project.json fields (bf)', () => {
  it('ensureIgnored adds node_modules to .gitignore unless a matching line is there', () => {
    const dir = fs.mkdtempSync(path.join(scratch, 'ignore-'));
    const file = path.join(dir, '.gitignore');
    expect(bfModule.ensureIgnored(dir)).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe('node_modules\n');
    expect(bfModule.ensureIgnored(dir)).toBe(false);
    // A folder-only pattern does not cover a link on every system, so the plain line is added; CRLF is kept.
    fs.writeFileSync(file, '*.db\r\nnode_modules/');
    expect(bfModule.ensureIgnored(dir)).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe('*.db\r\nnode_modules/\r\nnode_modules\r\n');
    for (const line of ['/node_modules', '**/node_modules', '  node_modules  ']) {
      fs.writeFileSync(file, `dist\n${line}\n`);
      expect(bfModule.ensureIgnored(dir)).toBe(false);
    }
  });

  it('bf init on a starter without node_modules in .gitignore adds it, and git add stays fast', async () => {
    const root = path.join(scratch, 'bare-projects');
    const dir = path.join(root, 'bare');
    for (const folder of ['starter', 'steps', 'checks']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ id: 'bare', title: 'Bare', summary: 'No .gitignore.', steps: [{ id: 'one', title: 'One', xp: 1 }] }));
    fs.writeFileSync(path.join(dir, 'starter', 'README.md'), 'bare\n');
    fs.writeFileSync(path.join(dir, 'steps', '01-one.md'), '## Goal\n');
    fs.writeFileSync(path.join(dir, 'checks', '01-one.test.mjs'), "import { test } from 'node:test';\ntest('ok', () => {});\n");
    const workspace = path.join(scratch, 'bare-ws');
    const init = await runBf(['init', 'bare', workspace], { env: { BOOTFORGE_PROJECTS: root, BOOTFORGE_URL: 'http://127.0.0.1:9' } });
    expect(init.code).toBe(0);
    expect(init.output).toContain('Added node_modules to .gitignore');
    expect(fs.readFileSync(path.join(workspace, '.gitignore'), 'utf8')).toBe('node_modules\n');
    if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0) {
      const add = bfModule.runGit(workspace, ['add', '-A'], { timeout: 30000, env: gitEnv });
      expect(add.error).toBeUndefined();
      const files = bfModule.runGit(workspace, ['ls-files'], { env: gitEnv }).stdout.split('\n').filter(Boolean);
      expect(files.some((name) => name.startsWith('node_modules'))).toBe(false);
    }
    removeWorkspace(workspace);
  }, 120000);

  it('runGit stops a slow git call with a readable error and never walks above the folder', () => {
    if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status !== 0) return;
    const slow = bfModule.runGit(scratch, ['--version'], { timeout: 1 });
    expect(slow.status).toBeNull();
    expect(slow.error.message).toMatch(/took longer than 1 ms .* was stopped/);
    // A folder with no repository of its own is not inside one, even when a parent folder is a repository.
    const plain = fs.mkdtempSync(path.join(scratch, 'norepo-'));
    expect(bfModule.runGit(plain, ['rev-parse', '--show-toplevel'], { env: gitEnv }).status).not.toBe(0);
    expect(bfModule.gitInfo(plain)).toBeNull();
  });

  it('readProject keeps keyIdeas, defaults them to [] and rejects malformed ones', () => {
    const project = bfModule.readProject('demo', projectsRoot);
    expect(project.steps[0].keyIdeas).toEqual(['express-api/handlers/one-idea', 'sql-data/queries/another-idea']);
    expect(project.steps[1].keyIdeas).toEqual([]);
    const root = path.join(scratch, 'bad-ideas');
    for (const [index, keyIdeas] of [['Not An Id'], 'one/two/three', ['ext:webhooks'], ['a/b/c', 'a/b/c']].entries()) {
      const dir = path.join(root, `bad${index}`);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ id: `bad${index}`, title: 'Bad', summary: 'Bad ideas.', steps: [{ id: 'one', title: 'One', xp: 1, keyIdeas }] }));
      expect(() => bfModule.readProject(`bad${index}`, root)).toThrow(/keyIdeas must be a list of distinct key idea ids/);
    }
  });

  it('validate-project --links-only fails links into archived courses or missing lessons', () => {
    // Any archived course that still has a build file; the gate must reject a link into it.
    const archive = JSON.parse(fs.readFileSync(path.join(repo, 'content', 'archive.json'), 'utf8')).courses ?? {};
    const archivedId = Object.keys(archive).find((id) => fs.existsSync(path.join(repo, 'content', 'build', `${id}.json`)));
    const lessonOf = (id) => {
      const built = JSON.parse(fs.readFileSync(path.join(repo, 'content', 'build', `${id}.json`), 'utf8'));
      const mod = built.modules[0];
      return `/lesson/${id}/${mod.id}/${mod.lessons[0].id}`;
    };
    const root = path.join(scratch, 'link-projects');
    const make = (id, lessons, markdown = '## Goal\n\n- [ ] done\n\n## If you are stuck\n\nRead on.\n') => {
      const dir = path.join(root, id);
      for (const folder of ['starter', 'steps', 'checks', 'solutions/01-one']) fs.mkdirSync(path.join(dir, folder), { recursive: true });
      fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ id, title: id, summary: 'Links.', steps: [{ id: 'one', title: 'One', xp: 1, lessons }] }));
      fs.writeFileSync(path.join(dir, 'starter', 'README.md'), 'x\n');
      fs.writeFileSync(path.join(dir, 'solutions', '01-one', 'a.txt'), 'x\n');
      fs.writeFileSync(path.join(dir, 'steps', '01-one.md'), markdown);
      fs.writeFileSync(path.join(dir, 'checks', '01-one.test.mjs'), "import { test } from 'node:test';\ntest('ok', () => {});\n");
    };
    const run = (id) => spawnSync(process.execPath, [path.join(repo, 'tools', 'validate-project.mjs'), '--project', id, '--links-only'], { encoding: 'utf8', env: { ...process.env, BOOTFORGE_PROJECTS: root }, timeout: 60000 });
    make('good', ['/lesson/express-api/handlers/handler-basics'], '## Goal\n\n- [ ] done\n\n## If you are stuck\n\nSee [this](/lesson/express-api/handlers/handler-basics) and [that](/lesson/ship-it-concepts/git-model/focused-commits).\n');
    // int1: PENDING is empty now that ship-it-concepts replaced git-workflow, node-tooling and deployment-ops (archived).
    const good = run('good');
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('Project good files and links valid. ✓');
    make('replaced', ['/lesson/express-api/handlers/handler-basics'], '## Goal\n\n- [ ] done\n\n## If you are stuck\n\n[old](/lesson/git-workflow/commits-snapshots/snapshots-index)\n');
    const replaced = run('replaced');
    expect(replaced.status).toBe(1);
    expect(replaced.stderr).toContain('but git-workflow is archived (replaced by ship-it-concepts)');
    make('missing', ['/lesson/express-api/handlers/no-such-lesson'], '## Goal\n\n- [ ] done\n\n## If you are stuck\n\n[x](/lesson/express-api/nope/nope)\n');
    const missing = run('missing');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('step "one" links to /lesson/express-api/handlers/no-such-lesson, which is not a lesson.');
    expect(missing.stderr).toContain('steps/01-one.md links to /lesson/express-api/nope/nope, which is not a lesson.');
    if (archivedId) {
      make('archived', [lessonOf(archivedId)]);
      const archived = run('archived');
      expect(archived.status).toBe(1);
      expect(archived.stderr).toContain(`but ${archivedId} is archived`);
    }
  }, 120000);

  it('orders the real projects by where they unlock on the path', () => {
    const real = bfModule.loadProjects({ root: path.join(repo, 'content', 'projects') });
    const ids = projectsModule.inPathOrder(real).map((project) => project.id);
    const known = ['task-api', 'task-web', 'inventory-api', 'ship-it'].filter((id) => ids.includes(id));
    expect(ids.filter((id) => known.includes(id))).toEqual(known);
  });
});
