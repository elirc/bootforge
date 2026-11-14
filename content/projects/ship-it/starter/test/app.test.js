import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';

/** Starts the app on a free port, runs `run(call)`, and always shuts the server down. */
async function withApp(options, run) {
  const app = createApp({ db: new DatabaseSync(':memory:'), now: () => 1_000, ...options });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return { status: response.status, body: await response.json() };
  };
  try {
    await run(call);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('a note can be created and read back', () => withApp({}, async (call) => {
  const created = await call('POST', '/notes', { title: '  Buy milk ' });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { id: 1, title: 'Buy milk', createdAt: 1_000 });
  assert.deepEqual((await call('GET', '/notes/1')).body, created.body);
  assert.deepEqual((await call('GET', '/notes')).body, { items: [created.body] });
}));

test('a blank title is a 400', () => withApp({}, async (call) => {
  assert.equal((await call('POST', '/notes', { title: '   ' })).status, 400);
}));

test('a missing note is a 404', () => withApp({}, async (call) => {
  assert.equal((await call('GET', '/notes/42')).status, 404);
}));

test('in read-only mode, writes answer 503 and reads still work', () => withApp({ readOnly: true }, async (call) => {
  const refused = await call('POST', '/notes', { title: 'x' });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.error.code, 'read_only');
  assert.equal((await call('GET', '/notes')).status, 200);
}));
