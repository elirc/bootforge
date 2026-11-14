import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTask, errorResponse, status, validationError, withApp } from './_helpers.mjs';

const post = (api, json) => api('POST', '/tasks', { json });

test('a missing, blank or non-text title is a 422 validation_failed that names the field', () => withApp(async ({ api }) => {
  validationError(await post(api, {}), ['title']);
  validationError(await post(api, { title: '   ' }), ['title']);
  validationError(await post(api, { title: 42 }), ['title']);
}));

test('length limits: title up to 200 characters, description up to 2000', () => withApp(async ({ api }) => {
  status(await post(api, { title: 'a'.repeat(200), description: 'b'.repeat(2000) }), 201);
  validationError(await post(api, { title: 'a'.repeat(201) }), ['title']);
  validationError(await post(api, { title: 'ok', description: 'b'.repeat(2001) }), ['description']);
}));

test('priority must be low, medium or high', () => withApp(async ({ api }) => {
  validationError(await post(api, { title: 'ok', priority: 'urgent' }), ['priority']);
}));

test('dueDate must be a real YYYY-MM-DD date or null', () => withApp(async ({ api }) => {
  status(await post(api, { title: 'ok', dueDate: '2028-02-29' }), 201);
  status(await post(api, { title: 'ok', dueDate: null }), 201);
  validationError(await post(api, { title: 'ok', dueDate: '2026-02-30' }), ['dueDate']);
  validationError(await post(api, { title: 'ok', dueDate: '01/11/2026' }), ['dueDate']);
  validationError(await post(api, { title: 'ok', dueDate: 20261101 }), ['dueDate']);
}));

test('tags are cleaned up: trimmed, lowercased, duplicates removed', () => withApp(async ({ api }) => {
  const task = await createTask(api, { tags: [' Work', 'work', 'HOME'] });
  assert.deepEqual(task.tags, ['work', 'home']);
}));

test('tags that cannot be cleaned up are rejected: not a list, not text, empty, over 30 characters, more than 10', () => withApp(async ({ api }) => {
  validationError(await post(api, { title: 'ok', tags: 'work' }), ['tags']);
  validationError(await post(api, { title: 'ok', tags: ['work', 7] }), ['tags']);
  validationError(await post(api, { title: 'ok', tags: ['  '] }), ['tags']);
  validationError(await post(api, { title: 'ok', tags: ['x'.repeat(31)] }), ['tags']);
  validationError(await post(api, { title: 'ok', tags: Array.from({ length: 11 }, (_, i) => `tag${i}`) }), ['tags']);
  status(await post(api, { title: 'ok', tags: Array.from({ length: 10 }, (_, i) => `tag${i}`) }), 201);
}));

test('every problem is reported in one response', () => withApp(async ({ api }) => {
  const res = await post(api, { title: '', priority: 'urgent', dueDate: 'tomorrow', tags: 'work' });
  const error = validationError(res, ['title', 'priority', 'dueDate', 'tags']);
  assert.equal(error.details.length, 4, 'There should be exactly one entry per broken field.');
}));

test('nothing is stored when validation fails', () => withApp(async ({ api, db }) => {
  await post(api, { title: 'ok', priority: 'urgent' });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 0);
}));

test('a body that is not a JSON object is a 400', () => withApp(async ({ api }) => {
  validationError(await api('POST', '/tasks', { json: ['Write report'] }), [], 400);
  const broken = await api('POST', '/tasks', { body: '{"title": "Write rep', headers: { 'content-type': 'application/json' } });
  errorResponse(broken, 400, 'invalid_json');
}));

test('404s use the same format: unknown routes and unknown tasks', () => withApp(async ({ api }) => {
  errorResponse(await api('GET', '/no-such-route'), 404, 'not_found');
  errorResponse(await api('GET', '/tasks/987654'), 404, 'not_found');
  errorResponse(await api('GET', '/tasks/abc'), 404, 'not_found');
}));

test('an unexpected failure is a 500 "internal" that does not leak details', () => withApp(async ({ api, db }) => {
  await createTask(api);
  db.close(); // Every query now throws, which stands in for any bug or outage.
  const res = await api('GET', '/tasks/1');
  const error = errorResponse(res, 500, 'internal');
  assert.doesNotMatch(res.text, /sqlite|database|stack|\.js|\n\s+at /i, `The 500 body should say nothing about what went wrong inside. It was: ${res.text}`);
  assert.equal(error.details, undefined);
}));
