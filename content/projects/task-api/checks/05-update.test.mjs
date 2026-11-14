import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTask, errorResponse, status, validationError, withApp } from './_helpers.mjs';

const patch = (api, id, json) => api('PATCH', `/tasks/${id}`, { json });

test('PATCH changes only the fields it sends, bumps the version and sets updatedAt', () => withApp(async ({ api, clock }) => {
  const task = await createTask(api, { description: 'Draft', priority: 'high', dueDate: '2026-11-01', tags: ['work'] });
  clock.advance(5000);
  const res = await patch(api, task.id, { version: 1, title: '  Write the report  ' });
  status(res, 200);
  assert.deepEqual(res.json, { ...task, title: 'Write the report', version: 2, updatedAt: clock() });
  assert.deepEqual((await api('GET', `/tasks/${task.id}`)).json, res.json, 'The change should be stored, not only echoed.');
}));

test('PATCH without a whole-number version is a 422', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  validationError(await patch(api, task.id, { title: 'No version' }), ['version']);
  validationError(await patch(api, task.id, { version: '1', title: 'Text version' }), ['version']);
}));

test('PATCH with an old version is a 409 version_conflict that reports the current version and changes nothing', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  status(await patch(api, task.id, { version: 1, title: 'First edit' }), 200);
  const stale = await patch(api, task.id, { version: 1, title: 'Second edit' });
  const error = errorResponse(stale, 409, 'version_conflict');
  assert.equal(error.details?.currentVersion, 2, 'Put the version the task has now in error.details.currentVersion.');
  const current = (await api('GET', `/tasks/${task.id}`)).json;
  assert.equal(current.title, 'First edit', 'A rejected edit must not overwrite the first one.');
  assert.equal(current.version, 2);
}));

test('PATCH with a version from the future is also a conflict', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  errorResponse(await patch(api, task.id, { version: 5, title: 'Guess' }), 409, 'version_conflict');
}));

test('after a conflict, retrying with the current version works', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  await patch(api, task.id, { version: 1, priority: 'high' });
  const retry = await patch(api, task.id, { version: 2, title: 'Second edit' });
  status(retry, 200);
  assert.equal(retry.json.version, 3);
  assert.equal(retry.json.priority, 'high', 'The retry keeps the other edit, because it only sends its own field.');
}));

test('moving to done sets completedAt from the clock; moving away clears it', () => withApp(async ({ api, clock }) => {
  const task = await createTask(api);
  clock.advance(1000);
  const doing = (await patch(api, task.id, { version: 1, status: 'doing' })).json;
  assert.equal(doing.status, 'doing');
  assert.equal(doing.completedAt, null);
  clock.advance(1000);
  const done = (await patch(api, task.id, { version: 2, status: 'done' })).json;
  assert.equal(done.completedAt, clock(), 'completedAt should be now() at the moment the task became done.');
  clock.advance(1000);
  const again = (await patch(api, task.id, { version: 3, title: 'Still done' })).json;
  assert.equal(again.completedAt, done.completedAt, 'Editing a done task without changing its status keeps completedAt.');
  const reopened = (await patch(api, task.id, { version: 4, status: 'todo' })).json;
  assert.equal(reopened.completedAt, null, 'Reopening a task clears completedAt.');
}));

test('null clears dueDate; a new tags list replaces the old one and is cleaned up', () => withApp(async ({ api }) => {
  const task = await createTask(api, { dueDate: '2026-11-01', tags: ['work'] });
  const res = await patch(api, task.id, { version: 1, dueDate: null, tags: ['Home', 'home ', 'garden'] });
  status(res, 200);
  assert.equal(res.json.dueDate, null);
  assert.deepEqual(res.json.tags, ['home', 'garden']);
}));

test('patched fields follow the same rules as on create, and a rejected patch changes nothing', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  validationError(await patch(api, task.id, { version: 1, title: '   ' }), ['title']);
  validationError(await patch(api, task.id, { version: 1, status: 'archived' }), ['status']);
  validationError(await patch(api, task.id, { version: 1, priority: 'urgent', dueDate: 'soon' }), ['priority', 'dueDate']);
  assert.deepEqual((await api('GET', `/tasks/${task.id}`)).json, task);
}));

test('fields the server owns cannot be patched', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  const res = await patch(api, task.id, { version: 1, title: 'Renamed', id: 999, ownerId: 4242, createdAt: 1, completedAt: 5 });
  status(res, 200);
  assert.deepEqual(res.json, { ...task, title: 'Renamed', version: 2, updatedAt: res.json.updatedAt });
}));

test('PATCH on a task that does not exist is a 404', () => withApp(async ({ api }) => {
  errorResponse(await patch(api, 987654, { version: 1, title: 'Nobody home' }), 404, 'not_found');
  errorResponse(await patch(api, 'abc', { version: 1, title: 'Nobody home' }), 404, 'not_found');
}));
