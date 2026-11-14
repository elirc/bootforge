import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { BASE, button, cleanup, createFakeApi, expectAlert, expectTitles, field, form, load, mount, projectDir, scratch, screen, settle, until } from './_helpers.mjs';

afterEach(cleanup);

const EMAIL = 'ana@example.com';
const PASSWORD = 'correct horse battery';

const authApi = (tasks = ['Write report']) => createFakeApi({ tasks, requireAuth: true, accounts: { [EMAIL]: PASSWORD } });

async function signInWithForm(user, email = EMAIL, password = PASSWORD) {
  let signIn;
  await until(() => { signIn = form('Sign in'); });
  const passwordField = field(signIn, /^password$/i);
  assert.equal(passwordField.getAttribute('type'), 'password', 'The Password field should be <input type="password">, so the password is not shown on screen.');
  await user.type(field(signIn, /^email$/i), email);
  await user.type(passwordField, password);
  await user.click(button(/^sign in$/i, signIn));
}

test('signIn sends POST <baseUrl>/sessions, and later requests carry the token', async () => {
  const { createClient } = await load();
  const fake = authApi();
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.signIn, 'function', 'The client needs a signIn(email, password) method.');
  await client.signIn(EMAIL, PASSWORD);
  const [call] = fake.callsTo('POST', '/sessions');
  assert.ok(call, `signIn should send POST ${BASE}/sessions.`);
  assert.deepEqual(call.body, { email: EMAIL, password: PASSWORD }, 'Send { email, password } as JSON.');
  const page = await client.listTasks();
  assert.equal(page.items.length, 1, 'After signIn, listTasks should work against an API that needs a session.');
  assert.equal(fake.callsTo('GET', '/tasks')[0].headers.authorization, 'Bearer token-1', 'Send the token from POST /sessions as "Authorization: Bearer <token>" on every later request.');
});

test('signOut sends DELETE <baseUrl>/sessions/current and stops sending the token', async () => {
  const { createClient } = await load();
  const fake = authApi();
  const client = createClient({ baseUrl: BASE, fetch: fake.fetch });
  assert.equal(typeof client.signOut, 'function', 'The client needs a signOut() method.');
  await client.signIn(EMAIL, PASSWORD);
  await client.signOut();
  assert.equal(fake.callsTo('DELETE', '/sessions/current').length, 1, 'signOut should end the session on the server with DELETE /sessions/current.');
  assert.equal(fake.sessions.size, 0);
  await client.listTasks().catch(() => {});
  assert.equal(fake.callsTo('GET', '/tasks').at(-1).headers.authorization, undefined, 'After signOut, forget the token: requests must not send it any more.');
});

test('a 401 shows a "Sign in" form with Email and Password fields', async () => {
  await mount({ fake: authApi() });
  await until(() => form('Sign in'));
  const signIn = form('Sign in');
  field(signIn, /^email$/i);
  field(signIn, /^password$/i);
  button(/^sign in$/i, signIn);
  assert.equal(screen.queryAllByRole('alert').length, 0, 'Needing to sign in is not an error: show the form, not an alert.');
});

test('a wrong password shows the server\'s message in an alert', async () => {
  const fake = authApi();
  const { user } = await mount({ fake });
  await signInWithForm(user, EMAIL, 'not the password');
  await expectAlert(/Email or password is incorrect\./);
  assert.ok(screen.queryByRole('form', { name: 'Sign in' }), 'Stay on the sign-in form after a failed attempt.');
});

test('signing in loads the list, and "Sign out" returns to the form', async () => {
  const fake = authApi(['Write report']);
  const { user } = await mount({ fake });
  await signInWithForm(user);
  await expectTitles(['Write report'], 'After signing in, the Tasks list');
  assert.equal(fake.callsTo('GET', '/tasks').at(-1).headers.authorization, 'Bearer token-1', 'Load the list with the new session.');
  await user.click(button(/^sign out$/i));
  await until(() => form('Sign in'));
  assert.equal(fake.callsTo('DELETE', '/sessions/current').length, 1, 'Sign out should end the session on the server.');
  assert.ok(screen.queryByText('Write report') == null, 'After signing out, the tasks must not stay on screen.');
});

/** The task-api reference (its starter plus the solutions of steps 1-8) in a temporary folder. */
async function startReferenceApi() {
  const dir = path.join(scratch('bf-task-web-api'), 'task-api');
  const source = path.join(projectDir, '..', 'task-api');
  fs.cpSync(path.join(source, 'starter'), dir, { recursive: true });
  for (const step of fs.readdirSync(path.join(source, 'solutions')).sort().filter((name) => Number(name.slice(0, 2)) <= 8)) {
    fs.cpSync(path.join(source, 'solutions', step), dir, { recursive: true });
  }
  const { createApp } = await import(pathToFileURL(path.join(dir, 'src', 'app.js')).href);
  let time = 1_750_000_000_000;
  const server = createApp({ db: new DatabaseSync(':memory:'), now: () => time++ }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { json, token } = {}) => {
    const response = await fetch(base + url, { method, headers: { ...(json ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: json ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(10_000) });
    const text = await response.text();
    return { status: response.status, json: text ? JSON.parse(text) : null };
  };
  const close = async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
  return { base, call, close };
}

test('end to end: sign in, add a task and complete it against the real task-api', async () => {
  const { createClient } = await load();
  const api = await startReferenceApi();
  try {
    assert.equal((await api.call('POST', '/users', { json: { email: EMAIL, password: PASSWORD } })).status, 201);
    const client = createClient({ baseUrl: api.base, fetch: (...args) => fetch(...args) });
    const { user } = await mount({ client });
    await signInWithForm(user);
    await until(() => assert.ok(screen.queryByText(/no tasks/i), 'After signing in to an empty account, the app should say there are no tasks.'), 15_000);
    const newTask = form('New task');
    await user.type(field(newTask, /^title$/i), 'Ship task-web');
    await user.click(button(/add task/i, newTask));
    await until(() => assert.ok(screen.queryByRole('checkbox', { name: 'Ship task-web' }), 'The created task should appear with its checkbox.'), 15_000);
    await user.click(screen.getByRole('checkbox', { name: 'Ship task-web' }));
    const session = await api.call('POST', '/sessions', { json: { email: EMAIL, password: PASSWORD } });
    await until(async () => {
      const list = await api.call('GET', '/tasks', { token: session.json.token });
      assert.equal(list.json?.items?.[0]?.status, 'done', 'Checking the box should mark the task done in task-api itself.');
    }, 15_000);
    await settle();
    assert.equal(screen.queryAllByRole('alert').length, 0, `No error should appear against the real API; the page says: ${screen.queryAllByRole('alert').map((element) => element.textContent).join(' / ')}`);
  } finally {
    cleanup();
    await api.close();
  }
});
