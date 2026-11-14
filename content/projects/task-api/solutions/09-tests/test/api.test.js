import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';

/**
 * Starts a fresh app on a free port with an empty in-memory database and a clock the test controls,
 * runs the test body, and always shuts the server down again.
 */
async function withApi(run) {
  const clock = { time: 1_000_000 };
  const db = new DatabaseSync(':memory:');
  const server = createApp({ db, now: () => clock.time }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (method, path, { token, json } = {}) => {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (json !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(base + path, {
      method,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
      // Generous, because the check runs a dozen copies of this suite at once; a hang still fails.
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };

  const signIn = async (email) => {
    const password = 'a long enough password';
    await call('POST', '/users', { json: { email, password } });
    const session = await call('POST', '/sessions', { json: { email, password } });
    return session.body.token;
  };

  try {
    await run({ call, signIn, clock });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

test('creating a task answers 201 with the stored task and where to find it', () => withApi(async ({ call, signIn }) => {
  const token = await signIn('ana@example.com');
  const created = await call('POST', '/tasks', { token, json: { title: '  Write report  ', tags: ['Work'] } });
  assert.equal(created.status, 201);
  assert.equal(created.body.title, 'Write report');
  assert.deepEqual(created.body.tags, ['work']);
  assert.equal(created.body.status, 'todo');
  assert.equal(created.body.version, 1);
  assert.equal(created.headers.get('location'), `/tasks/${created.body.id}`);

  const fetched = await call('GET', `/tasks/${created.body.id}`, { token });
  assert.equal(fetched.status, 200);
  assert.deepEqual(fetched.body, created.body);
}));

test('a blank title is rejected with 422 and names the field', () => withApi(async ({ call, signIn }) => {
  const token = await signIn('ana@example.com');
  const response = await call('POST', '/tasks', { token, json: { title: '   ' } });
  assert.equal(response.status, 422);
  assert.equal(response.body.error.code, 'validation_failed');
  assert.ok(response.body.error.details.some((problem) => problem.field === 'title'));
}));

test('a patch changes only the fields it sends and bumps the version', () => withApi(async ({ call, signIn, clock }) => {
  const token = await signIn('ana@example.com');
  const { body: task } = await call('POST', '/tasks', { token, json: { title: 'Write report', priority: 'high' } });
  clock.time += 5000;
  const patched = await call('PATCH', `/tasks/${task.id}`, { token, json: { version: 1, status: 'done' } });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.status, 'done');
  assert.equal(patched.body.priority, 'high');
  assert.equal(patched.body.version, 2);
  assert.equal(patched.body.completedAt, clock.time);
}));

test('a patch with a stale version is a 409 and changes nothing', () => withApi(async ({ call, signIn }) => {
  const token = await signIn('ana@example.com');
  const { body: task } = await call('POST', '/tasks', { token, json: { title: 'Write report' } });
  await call('PATCH', `/tasks/${task.id}`, { token, json: { version: 1, title: 'First edit' } });

  const stale = await call('PATCH', `/tasks/${task.id}`, { token, json: { version: 1, title: 'Second edit' } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, 'version_conflict');

  const current = await call('GET', `/tasks/${task.id}`, { token });
  assert.equal(current.body.title, 'First edit');
}));

test('a patch with null clears the due date', () => withApi(async ({ call, signIn }) => {
  const token = await signIn('ana@example.com');
  const { body: task } = await call('POST', '/tasks', { token, json: { title: 'Write report', dueDate: '2026-03-01' } });
  const cleared = await call('PATCH', `/tasks/${task.id}`, { token, json: { version: 1, dueDate: null } });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.dueDate, null);
}));

test('requests without a session are rejected', () => withApi(async ({ call }) => {
  const response = await call('GET', '/tasks');
  assert.equal(response.status, 401);
}));

test('a session stops working once it expires', () => withApi(async ({ call, signIn, clock }) => {
  const token = await signIn('ana@example.com');
  assert.equal((await call('GET', '/tasks', { token })).status, 200);
  clock.time += 8 * 24 * 60 * 60 * 1000;
  assert.equal((await call('GET', '/tasks', { token })).status, 401);
}));

test('one user cannot read, change or delete another user\'s task', () => withApi(async ({ call, signIn }) => {
  const ana = await signIn('ana@example.com');
  const ben = await signIn('ben@example.com');
  const { body: task } = await call('POST', '/tasks', { token: ana, json: { title: 'Private' } });

  assert.equal((await call('GET', `/tasks/${task.id}`, { token: ben })).status, 404);
  assert.equal((await call('PATCH', `/tasks/${task.id}`, { token: ben, json: { version: 1, title: 'Mine now' } })).status, 404);
  assert.equal((await call('DELETE', `/tasks/${task.id}`, { token: ben })).status, 404);
  assert.deepEqual((await call('GET', '/tasks', { token: ben })).body.items, []);
  assert.equal((await call('GET', `/tasks/${task.id}`, { token: ana })).body.title, 'Private');
}));

test('a deleted task disappears from reads and lists until it is restored', () => withApi(async ({ call, signIn }) => {
  const token = await signIn('ana@example.com');
  const { body: keep } = await call('POST', '/tasks', { token, json: { title: 'Keep' } });
  const { body: drop } = await call('POST', '/tasks', { token, json: { title: 'Drop' } });

  assert.equal((await call('DELETE', `/tasks/${drop.id}`, { token })).status, 204);
  assert.equal((await call('GET', `/tasks/${drop.id}`, { token })).status, 404);
  const listed = await call('GET', '/tasks', { token });
  assert.deepEqual(listed.body.items.map((task) => task.id), [keep.id]);

  assert.equal((await call('POST', `/tasks/${drop.id}/restore`, { token })).status, 200);
  assert.equal((await call('GET', '/tasks', { token })).body.items.length, 2);
}));

test('pages follow each other without gaps or repeats', () => withApi(async ({ call, signIn, clock }) => {
  const token = await signIn('ana@example.com');
  for (let n = 1; n <= 5; n++) {
    clock.time += 1000;
    await call('POST', '/tasks', { token, json: { title: `Task ${n}` } });
  }
  const first = await call('GET', '/tasks?limit=2', { token });
  assert.deepEqual(first.body.items.map((task) => task.title), ['Task 5', 'Task 4']);
  const second = await call('GET', `/tasks?limit=2&cursor=${first.body.nextCursor}`, { token });
  assert.deepEqual(second.body.items.map((task) => task.title), ['Task 3', 'Task 2']);
  const third = await call('GET', `/tasks?limit=2&cursor=${second.body.nextCursor}`, { token });
  assert.deepEqual(third.body.items.map((task) => task.title), ['Task 1']);
  assert.equal(third.body.nextCursor, null);
}));
