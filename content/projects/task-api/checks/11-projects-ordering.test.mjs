import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { columnsOf, createTask, errorResponse, inWorkspace, status, taskShape, validationError, withApp } from './_helpers.mjs';

/** Creates a project and returns it. */
async function createProject(api, name = 'Launch') {
  const res = await api('POST', '/projects', { json: { name } });
  status(res, 201);
  return res.json;
}

/** Creates a task inside a project and returns it. */
async function addTask(api, project, title) {
  const res = await api('POST', `/projects/${project.id}/tasks`, { json: { title } });
  status(res, 201);
  return res.json;
}

/** The project's tasks in list order, with a readable failure when the list is not { items }. */
async function listOf(api, project) {
  const res = await api('GET', `/projects/${project.id}/tasks`);
  status(res, 200);
  assert.ok(Array.isArray(res.json?.items), `${res.label} should answer { "items": [...] }.`);
  return res.json.items;
}
const titlesOf = async (api, project) => (await listOf(api, project)).map((task) => task.title);

/** Asserts that every rank is a string and that the ranks strictly increase down the list. */
function ranksAscend(items, when) {
  const ranks = items.map((task) => task.rank);
  for (const [index, rank] of ranks.entries()) {
    assert.equal(typeof rank, 'string', `${when}: task "${items[index].title}" should have a rank that is a string (a fractional rank key), but it is ${JSON.stringify(rank)}.`);
  }
  assert.equal(new Set(ranks).size, ranks.length, `${when}: two tasks share a rank (${JSON.stringify(ranks)}). Every task needs its own place; integer positions collide when two tasks move into the same gap.`);
  for (let index = 1; index < ranks.length; index++) {
    assert.ok(ranks[index - 1] < ranks[index], `${when}: the list is not sorted by rank with plain string comparison: ${JSON.stringify(ranks)}.`);
  }
}

const move = (api, project, task, after, version = task.version) =>
  api('POST', `/projects/${project.id}/tasks/${task.id}/move`, { json: { after: after === null ? null : after.id, version } });

/** Moves and returns the moved task. */
async function moved(api, project, task, after, version) {
  const res = await move(api, project, task, after, version);
  status(res, 200);
  return res.json;
}

test('migration 4 adds a projects table, and tasks get project_id and rank with an index led by project_id', () => withApp(async ({ db }) => {
  const projects = columnsOf(db, 'projects');
  assert.ok(projects.length > 0, 'Add a projects table in a new migration at the end of the list. Never edit a migration that has already run.');
  for (const column of ['id', 'owner_id', 'name']) assert.ok(projects.includes(column), `The projects table needs a ${column} column.`);
  const tasks = columnsOf(db, 'tasks');
  for (const column of ['project_id', 'rank']) assert.ok(tasks.includes(column), `The tasks table needs a ${column} column (ALTER TABLE tasks ADD COLUMN ...).`);
  const led = db.prepare('PRAGMA index_list(tasks)').all()
    .some((index) => db.prepare(`PRAGMA index_info(${JSON.stringify(index.name)})`).all().find((column) => column.seqno === 0)?.name === 'project_id');
  assert.ok(led, 'Add an index on tasks whose first column is project_id, for example (project_id, rank): listing a project must not scan every task.');
}));

test('POST /projects answers 201 with the project and a Location; a blank name is a 422; GET /projects lists only yours', () => withApp(async ({ api, signUp }) => {
  const res = await api('POST', '/projects', { json: { name: '  Launch  ' } });
  status(res, 201);
  assert.ok(Number.isInteger(res.json?.id), 'The body should be the new project, with its id.');
  assert.equal(res.json.name, 'Launch', 'Trim the name before storing it.');
  assert.equal(res.headers.get('location'), `/projects/${res.json.id}`);
  validationError(await api('POST', '/projects', { json: { name: '   ' } }), ['name']);
  validationError(await api('POST', '/projects', { json: {} }), ['name']);

  const ben = await signUp('ben@example.com');
  await createProject(ben.api, 'Ben only');
  const mine = await api('GET', '/projects');
  status(mine, 200);
  assert.deepEqual(mine.json?.items?.map((project) => project.name), ['Launch'], 'GET /projects answers { items } with only the signed-in user\'s projects.');
  status(await api('GET', `/projects/${res.json.id}`), 200);
}));

test("another user's project answers 404 on every route, and nothing is created in it", () => withApp(async ({ signUp }) => {
  const ana = await signUp('ana@example.com');
  const ben = await signUp('ben@example.com');
  const project = await createProject(ana.api);
  const task = await addTask(ana.api, project, 'Private');
  const attempts = [
    ['GET', `/projects/${project.id}`], ['GET', `/projects/${project.id}?dryRun=delete`], ['DELETE', `/projects/${project.id}`],
    ['GET', `/projects/${project.id}/tasks`], ['POST', `/projects/${project.id}/tasks`, { title: 'Planted' }],
    ['GET', `/projects/${project.id}/tasks/${task.id}`], ['POST', `/projects/${project.id}/tasks/${task.id}/move`, { after: null, version: task.version }],
  ];
  for (const [method, url, json] of attempts) errorResponse(await ben.api(method, url, { json }), 404, 'not_found');
  assert.deepEqual(await titlesOf(ana.api, project), ['Private'], "Ben's requests must not add or change anything in Ana's project.");
  status(await ana.api('GET', `/projects/${project.id}`), 200);
  errorResponse(await ana.api('GET', '/projects/987654'), 404, 'not_found');
}));

test('POST /projects/:id/tasks creates a task in the project, validated like POST /tasks, at the end of the order', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const res = await api('POST', `/projects/${project.id}/tasks`, { json: { title: '  Draft  ', priority: 'high' } });
  status(res, 201);
  taskShape(res.json, `The body of POST /projects/${project.id}/tasks`);
  assert.equal(res.json.title, 'Draft');
  assert.equal(res.json.projectId, project.id, 'A project task shows its projectId.');
  assert.equal(res.headers.get('location'), `/projects/${project.id}/tasks/${res.json.id}`);
  validationError(await api('POST', `/projects/${project.id}/tasks`, { json: { title: '' } }), ['title']);
  await addTask(api, project, 'Review');
  await addTask(api, project, 'Publish');
  const items = await listOf(api, project);
  assert.deepEqual(items.map((task) => task.title), ['Draft', 'Review', 'Publish'], 'New tasks go to the end of the project\'s order.');
  ranksAscend(items, 'After three creates');
  assert.deepEqual((await api('GET', `/projects/${project.id}/tasks/${res.json.id}`)).json, items[0], 'GET /projects/:id/tasks/:taskId returns the same task the list shows.');
}));

test('a task fetched through the wrong project answers 404, and so does a task that is in no project', () => withApp(async ({ api }) => {
  const launch = await createProject(api, 'Launch');
  const garden = await createProject(api, 'Garden');
  const task = await addTask(api, launch, 'Draft');
  const loose = await createTask(api, { title: 'Inbox' });
  errorResponse(await api('GET', `/projects/${garden.id}/tasks/${task.id}`), 404, 'not_found');
  errorResponse(await move(api, garden, task, null), 404, 'not_found');
  errorResponse(await api('GET', `/projects/${launch.id}/tasks/${loose.id}`), 404, 'not_found');
  assert.deepEqual(await titlesOf(api, garden), [], 'The Garden project has no tasks. Scope the query by project_id, not only by task id.');
  status(await api('GET', `/projects/${launch.id}/tasks/${task.id}`), 200);
}));

test('deleting a project with tasks answers 409 project_not_empty, the dry run predicts it, and nothing is deleted', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const keep = await addTask(api, project, 'Keep');
  const binned = await addTask(api, project, 'Binned');
  status(await api('DELETE', `/tasks/${binned.id}`), 204);

  const preview = await api('GET', `/projects/${project.id}?dryRun=delete`);
  status(preview, 200);
  assert.deepEqual(preview.json, { action: 'delete', allowed: false, blockers: { tasks: 1, deletedTasks: 1 } },
    'The dry run answers { action: "delete", allowed, blockers: { tasks, deletedTasks } }: tasks in the list and tasks in the bin both block a restrict delete.');
  const refused = errorResponse(await api('DELETE', `/projects/${project.id}`), 409, 'project_not_empty');
  assert.deepEqual(refused.details, preview.json.blockers, 'The 409 details must be the same counts the dry run showed.');
  status(await api('GET', `/projects/${project.id}`), 200);
  assert.deepEqual(await titlesOf(api, project), ['Keep'], 'A refused delete must not remove any task. A cascade deletes customer data.');
  status(await api('POST', `/tasks/${binned.id}/restore`), 200);
  validationError(await api('GET', `/projects/${project.id}?dryRun=rename`), ['dryRun'], 400);

  for (const task of [keep, binned]) status(await api('DELETE', `/tasks/${task.id}?permanent=true`), 204);
  const empty = await api('GET', `/projects/${project.id}?dryRun=delete`);
  assert.deepEqual(empty.json, { action: 'delete', allowed: true, blockers: { tasks: 0, deletedTasks: 0 } });
  status(await api('GET', `/projects/${project.id}`), 200);
  status(await api('DELETE', `/projects/${project.id}`), 204);
  errorResponse(await api('GET', `/projects/${project.id}`), 404, 'not_found');
  errorResponse(await api('DELETE', `/projects/${project.id}`), 404, 'not_found');
}));

test('a move puts the task directly after the named task, or first with after: null, and bumps its version', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const tasks = [];
  for (const title of ['A', 'B', 'C', 'D']) tasks.push(await addTask(api, project, title));
  const [taskA, , taskC, taskD] = tasks;
  const afterMove = await moved(api, project, taskD, taskA);
  assert.equal(afterMove.version, taskD.version + 1, 'A move changes the task, so its version goes up by one.');
  assert.deepEqual(await titlesOf(api, project), ['A', 'D', 'B', 'C'], 'Moving D after A should give A, D, B, C.');
  await moved(api, project, taskC, null);
  const items = await listOf(api, project);
  assert.deepEqual(items.map((task) => task.title), ['C', 'A', 'D', 'B'], 'Moving C with after: null should put it first.');
  ranksAscend(items, 'After two moves');
  const everywhere = (await api('GET', '/tasks')).json.items.map((task) => task.title).sort();
  assert.deepEqual(everywhere, ['A', 'B', 'C', 'D'], 'GET /tasks still lists every task you own, project tasks included.');
}));

test('a move needs the current version, and after must be another visible task of the same project', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const other = await createProject(api, 'Other');
  const a = await addTask(api, project, 'A');
  const b = await addTask(api, project, 'B');
  const gone = await addTask(api, project, 'Gone');
  const elsewhere = await addTask(api, other, 'Elsewhere');
  status(await api('DELETE', `/tasks/${gone.id}`), 204);

  const fresh = await moved(api, project, b, null);
  const stale = errorResponse(await move(api, project, b, a, b.version), 409, 'version_conflict');
  assert.equal(stale.details?.currentVersion, fresh.version, 'The 409 says which version is current, like PATCH /tasks/:id.');
  assert.deepEqual(await titlesOf(api, project), ['B', 'A'], 'A move with an old version must not change the order.');
  validationError(await move(api, project, fresh, fresh), ['after']);
  validationError(await move(api, project, fresh, elsewhere), ['after']);
  validationError(await move(api, project, fresh, gone), ['after']);
  validationError(await api('POST', `/projects/${project.id}/tasks/${fresh.id}/move`, { json: { after: a.id } }), ['version']);
}));

test('two concurrent moves into the same gap both land, and every rank stays distinct', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const tasks = [];
  for (const title of ['A', 'B', 'C', 'D', 'E']) tasks.push(await addTask(api, project, title));
  const [a, , , d, e] = tasks;
  const answers = await Promise.all([move(api, project, d, a), move(api, project, e, a)]);
  for (const res of answers) status(res, 200);
  const items = await listOf(api, project);
  const titles = items.map((task) => task.title);
  assert.equal(titles.length, 5, `Every task should still be listed once: ${titles.join(', ')}.`);
  assert.equal(titles[0], 'A');
  assert.deepEqual(titles.slice(1, 3).sort(), ['D', 'E'], `Both moved tasks should sit directly after A: ${titles.join(', ')}.`);
  assert.deepEqual(titles.slice(3), ['B', 'C']);
  ranksAscend(items, 'After two moves into the same gap');
}));

test('after 60 moves between the same two neighbours the ranks are still distinct and the order exact', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const first = await addTask(api, project, 'First');
  await addTask(api, project, 'Last');
  const movers = [];
  for (const title of ['M1', 'M2', 'M3']) movers.push(await addTask(api, project, title));
  // Each move goes directly after First, so the gap between First and the task below it halves every
  // time. Floating-point positions run out of digits after about 52 halvings; rank keys just get longer.
  for (let round = 0; round < 60; round++) {
    const index = round % 3;
    movers[index] = await moved(api, project, movers[index], first);
  }
  const items = await listOf(api, project);
  assert.deepEqual(items.map((task) => task.title), ['First', 'M3', 'M2', 'M1', 'Last'], 'Each move should land directly after First.');
  ranksAscend(items, 'After 60 moves into the same gap');
}));

test('project tasks still work through /tasks: read, update with the new version, and soft delete', () => withApp(async ({ api }) => {
  const project = await createProject(api);
  const a = await addTask(api, project, 'A');
  const b = await addTask(api, project, 'B');
  const read = await api('GET', `/tasks/${a.id}`);
  status(read, 200);
  taskShape(read.json, `GET /tasks/${a.id}`);
  const after = await moved(api, project, a, b);
  const patched = await api('PATCH', `/tasks/${a.id}`, { json: { version: after.version, title: 'A, renamed' } });
  status(patched, 200);
  const nested = await api('GET', `/projects/${project.id}/tasks/${a.id}`);
  assert.equal(nested.json?.title, 'A, renamed', 'A change made through /tasks/:id shows through the project too.');
  assert.equal(nested.json.rank, after.rank, 'An update through /tasks/:id keeps the task\'s place in its project.');
  status(await api('DELETE', `/tasks/${b.id}`), 204);
  assert.deepEqual(await titlesOf(api, project), ['A, renamed'], 'A task in the bin is not listed in its project.');
}));

test('README.md documents the project routes, the dry run and project_not_empty', () => {
  const readme = fs.existsSync(inWorkspace('README.md')) ? fs.readFileSync(inWorkspace('README.md'), 'utf8') : '';
  for (const text of ['POST /projects', 'GET /projects', 'DELETE /projects/:id', '/projects/:id/tasks', '/move', 'dryRun=delete', 'project_not_empty']) {
    assert.ok(readme.includes(text), `Add the new routes to README.md: it does not mention "${text}".`);
  }
});
