import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTask, status, taskShape, withApp } from './_helpers.mjs';

test('POST /tasks answers 201 with the new task and a Location header', () => withApp(async ({ api }) => {
  const res = await api('POST', '/tasks', { json: { title: 'Write report' } });
  status(res, 201);
  taskShape(res.json, 'The body of POST /tasks');
  assert.equal(res.headers.get('location'), `/tasks/${res.json.id}`, 'Set the Location header to the path of the new task, for example /tasks/7.');
}));

test('a new task gets the defaults from the model', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  const { id, ownerId, ...rest } = task;
  assert.deepEqual(rest, {
    title: 'Write report', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [],
    version: 1, createdAt: task.createdAt, updatedAt: task.createdAt, completedAt: null,
  });
}));

test('the fields the client may set are stored: title (trimmed), description, priority, dueDate, tags', () => withApp(async ({ api }) => {
  const task = await createTask(api, { title: '  Plan the trip  ', description: 'Flights first', priority: 'high', dueDate: '2026-11-01', tags: ['travel', 'family'] });
  assert.equal(task.title, 'Plan the trip', 'Trim the title before storing it.');
  assert.equal(task.description, 'Flights first');
  assert.equal(task.priority, 'high');
  assert.equal(task.dueDate, '2026-11-01');
  assert.deepEqual(task.tags, ['travel', 'family']);
}));

test('createdAt and updatedAt come from the injected clock', () => withApp(async ({ api, clock }) => {
  clock.advance(1234);
  const task = await createTask(api);
  assert.equal(task.createdAt, clock(), `createdAt should be now() (${clock()}) but was ${task.createdAt}. Do not call Date.now() in the app.`);
  assert.equal(task.updatedAt, clock());
}));

test('fields the server owns are ignored when the client sends them', () => withApp(async ({ api, clock }) => {
  const honest = await createTask(api);
  const task = await createTask(api, { id: 999, ownerId: 4242, status: 'done', version: 7, createdAt: 1, completedAt: 5 });
  assert.notEqual(task.id, 999, 'The database assigns the id.');
  assert.equal(task.ownerId, honest.ownerId, 'ownerId must never come from the request body.');
  assert.equal(task.status, 'todo', 'A new task always starts as todo.');
  assert.equal(task.version, 1);
  assert.equal(task.createdAt, clock());
  assert.equal(task.completedAt, null);
}));

test('the task is stored in SQLite, with the tags as JSON text', () => withApp(async ({ api, db }) => {
  const task = await createTask(api, { tags: ['work', 'urgent'] });
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);
  assert.ok(row, 'After POST /tasks there should be a row in the tasks table with the returned id.');
  assert.equal(row.title, 'Write report');
  assert.deepEqual(JSON.parse(row.tags), ['work', 'urgent'], 'Store tags with JSON.stringify and read them back with JSON.parse.');
}));

test('GET /tasks/:id returns the same task that POST returned', () => withApp(async ({ api }) => {
  await createTask(api, { title: 'Another task' });
  const task = await createTask(api, { tags: ['work'], dueDate: '2026-12-24' });
  const res = await api('GET', `/tasks/${task.id}`);
  status(res, 200);
  assert.deepEqual(res.json, task);
}));

test('GET /tasks/:id answers 404 for an id that does not exist or is not a number', () => withApp(async ({ api }) => {
  await createTask(api);
  status(await api('GET', '/tasks/987654'), 404);
  status(await api('GET', '/tasks/abc'), 404);
  status(await api('GET', '/tasks/1.5'), 404);
}));
