import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PASSWORD, columnsOf, createTask, errorResponse, status, validationError, withApp } from './_helpers.mjs';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const credentials = (email, password = PASSWORD) => ({ json: { email, password } });

/** Every stored value of a table, as text, to look for secrets that should not be there. */
const storedValues = (db, table) => db.prepare(`SELECT * FROM ${table}`).all().flatMap((row) => Object.values(row).map(String));

test('POST /users creates an account and answers 201 with { id, email } and nothing secret', () => withApp(async ({ anonymous }) => {
  const res = await anonymous('POST', '/users', credentials('  Ana@Example.com '));
  status(res, 201);
  assert.ok(Number.isInteger(res.json?.id), 'The body should include the new user id.');
  assert.equal(res.json.email, 'ana@example.com', 'Store and return the email trimmed and lowercased.');
  assert.deepEqual(Object.keys(res.json).sort(), ['email', 'id'], 'Return only id and email. Never send the password or its hash back.');
}));

test('POST /users validates the email and requires a password of at least 8 characters', () => withApp(async ({ anonymous }) => {
  validationError(await anonymous('POST', '/users', credentials('not-an-email')), ['email']);
  validationError(await anonymous('POST', '/users', credentials('ana@example.com', 'short')), ['password']);
  validationError(await anonymous('POST', '/users', { json: {} }), ['email', 'password']);
}));

test('a second account with the same email is a 409 email_taken, whatever the letter case', () => withApp(async ({ anonymous }) => {
  status(await anonymous('POST', '/users', credentials('ana@example.com')), 201);
  errorResponse(await anonymous('POST', '/users', credentials('ANA@example.com')), 409, 'email_taken');
}));

test('the password is stored as a salted hash, never as plain text', () => withApp(async ({ anonymous, db }) => {
  await anonymous('POST', '/users', credentials('ana@example.com'));
  await anonymous('POST', '/users', credentials('ben@example.com'));
  assert.ok(columnsOf(db, 'users').length > 0, 'Add a users table in a new migration.');
  const values = storedValues(db, 'users');
  assert.ok(!values.some((value) => value.includes(PASSWORD)), 'The users table contains the plain password.');
  const rows = db.prepare('SELECT * FROM users').all();
  const secrets = rows.map((row) => Object.entries(row).filter(([name]) => !['id', 'email', 'created_at'].includes(name)).map(([, value]) => String(value)).join('|'));
  assert.notEqual(secrets[0], secrets[1], 'Two users with the same password must not have the same stored hash. Use a random salt per user.');
}));

test('POST /sessions answers 201 with a token and an expiry 7 days ahead on the injected clock', () => withApp(async ({ anonymous, clock }) => {
  await anonymous('POST', '/users', credentials('ana@example.com'));
  clock.advance(5000);
  const res = await anonymous('POST', '/sessions', credentials('Ana@example.com'));
  status(res, 201);
  assert.ok(typeof res.json?.token === 'string' && res.json.token.length >= 32, 'token should be a long random string (at least 32 characters).');
  assert.equal(res.json.expiresAt, clock() + WEEK, 'expiresAt should be now() plus 7 days in milliseconds.');
  const again = await anonymous('POST', '/sessions', credentials('ana@example.com'));
  assert.notEqual(again.json.token, res.json.token, 'Every sign-in gets its own random token.');
}));

test('a wrong password and an unknown email get the same 401 invalid_credentials', () => withApp(async ({ anonymous }) => {
  await anonymous('POST', '/users', credentials('ana@example.com'));
  const wrong = errorResponse(await anonymous('POST', '/sessions', credentials('ana@example.com', 'not the password')), 401, 'invalid_credentials');
  const unknown = errorResponse(await anonymous('POST', '/sessions', credentials('nobody@example.com')), 401, 'invalid_credentials');
  assert.equal(unknown.message, wrong.message, 'Use one message for both cases, so the API does not reveal which emails have accounts.');
  errorResponse(await anonymous('POST', '/sessions', { json: {} }), 401, 'invalid_credentials');
}));

test('the database stores a hash of the session token, not the token', () => withApp(async ({ signUp, db }) => {
  const ana = await signUp('ana@example.com');
  assert.ok(columnsOf(db, 'sessions').length > 0, 'Add a sessions table in a new migration.');
  const values = storedValues(db, 'sessions');
  assert.ok(values.length > 0, 'Signing in should store a session row.');
  assert.ok(!values.some((value) => value.includes(ana.token)), 'The sessions table contains the raw token. Store a SHA-256 hash of it and hash the incoming token to look it up.');
}));

test('every /tasks route answers 401 unauthorized without a valid token; /health stays open', () => withApp(async ({ anonymous, client, api }) => {
  const task = await createTask(api);
  const attempts = [['GET', '/tasks'], ['POST', '/tasks'], ['GET', `/tasks/${task.id}`], ['PATCH', `/tasks/${task.id}`], ['DELETE', `/tasks/${task.id}`], ['POST', `/tasks/${task.id}/restore`]];
  for (const [method, url] of attempts) {
    errorResponse(await anonymous(method, url, { json: method === 'GET' || method === 'DELETE' ? undefined : { title: 'x', version: 1 } }), 401, 'unauthorized');
  }
  errorResponse(await client('made-up-token')('GET', '/tasks'), 401, 'unauthorized');
  errorResponse(await anonymous('GET', '/tasks', { headers: { authorization: 'Basic abc' } }), 401, 'unauthorized');
  status(await anonymous('GET', '/health'), 200);
  status(await api('GET', `/tasks/${task.id}`), 200);
}));

test('a new task belongs to the signed-in user', () => withApp(async ({ signUp }) => {
  const ana = await signUp('ana@example.com');
  const task = await createTask(ana.api, { ownerId: 4242 });
  assert.equal(task.ownerId, ana.user.id, 'ownerId comes from the session, never from the request body.');
}));

test("another user's task looks like it does not exist: 404 on read, update, delete and restore", () => withApp(async ({ signUp }) => {
  const ana = await signUp('ana@example.com');
  const ben = await signUp('ben@example.com');
  const task = await createTask(ana.api, { title: 'Private' });
  errorResponse(await ben.api('GET', `/tasks/${task.id}`), 404, 'not_found');
  errorResponse(await ben.api('PATCH', `/tasks/${task.id}`, { json: { version: 1, title: 'Mine now' } }), 404, 'not_found');
  errorResponse(await ben.api('DELETE', `/tasks/${task.id}`), 404, 'not_found');
  errorResponse(await ben.api('DELETE', `/tasks/${task.id}?permanent=true`), 404, 'not_found');
  assert.deepEqual((await ana.api('GET', `/tasks/${task.id}`)).json, task, "Ben's requests must not have changed Ana's task.");

  await ana.api('DELETE', `/tasks/${task.id}`);
  errorResponse(await ben.api('POST', `/tasks/${task.id}/restore`), 404, 'not_found');
  status(await ana.api('POST', `/tasks/${task.id}/restore`), 200);
}));

test('GET /tasks lists only the tasks of the signed-in user', () => withApp(async ({ signUp }) => {
  const ana = await signUp('ana@example.com');
  const ben = await signUp('ben@example.com');
  await createTask(ana.api, { title: 'ana 1' });
  await createTask(ben.api, { title: 'ben 1' });
  await createTask(ana.api, { title: 'ana 2' });
  assert.deepEqual((await ana.api('GET', '/tasks')).json.items.map((task) => task.title), ['ana 2', 'ana 1']);
  assert.deepEqual((await ben.api('GET', '/tasks?limit=1')).json, { items: (await ben.api('GET', '/tasks')).json.items, nextCursor: null });
}));

test('a session stops working when it expires on the injected clock', () => withApp(async ({ signUp, clock }) => {
  const ana = await signUp('ana@example.com');
  clock.advance(WEEK - 1000);
  status(await ana.api('GET', '/tasks'), 200);
  clock.advance(2000);
  errorResponse(await ana.api('GET', '/tasks'), 401, 'unauthorized');
}));

test('DELETE /sessions/current signs out: 204, and the token stops working', () => withApp(async ({ signUp, anonymous }) => {
  const ana = await signUp('ana@example.com');
  const other = await anonymous('POST', '/sessions', credentials('ana@example.com'));
  const res = await ana.api('DELETE', '/sessions/current');
  status(res, 204);
  errorResponse(await ana.api('GET', '/tasks'), 401, 'unauthorized');
  errorResponse(await ana.api('DELETE', '/sessions/current'), 401, 'unauthorized');
  const stillIn = await anonymous('GET', '/tasks', { headers: { authorization: `Bearer ${other.json.token}` } });
  status(stillIn, 200);
}));

test('signing in rotates the session: the token sent with POST /sessions stops working, the new one works', () => withApp(async ({ signUp, anonymous, client }) => {
  const ana = await signUp('ana@example.com');
  const laptop = await anonymous('POST', '/sessions', credentials('ana@example.com'));
  status(laptop, 201);
  // The client still holds a token (planted, or left over from an earlier sign-in) and signs in again.
  const res = await ana.api('POST', '/sessions', credentials('ana@example.com'));
  status(res, 201);
  assert.ok(typeof res.json?.token === 'string' && res.json.token !== ana.token, 'A sign-in must answer with a new token, never the one the request already carried.');
  const old = await ana.api('GET', '/tasks');
  if (old.status !== 401) assert.fail(`The token sent with POST /sessions still works after the sign-in (GET /tasks answered ${old.status}). End that session when the sign-in succeeds, so a token that existed before the sign-in (a planted one, in session fixation) is useless after it.`);
  status(await client(res.json.token)('GET', '/tasks'), 200);
  status(await client(laptop.json.token)('GET', '/tasks'), 200);
}));

test('a signed-out token stays dead after the same user signs in again', () => withApp(async ({ signUp, anonymous, client }) => {
  const ana = await signUp('ana@example.com');
  status(await ana.api('DELETE', '/sessions/current'), 204);
  const again = await anonymous('POST', '/sessions', credentials('ana@example.com'));
  status(again, 201);
  assert.notEqual(again.json.token, ana.token, 'Signing in after a sign-out must create a new session, not bring the old one back.');
  errorResponse(await ana.api('GET', '/tasks'), 401, 'unauthorized');
  status(await client(again.json.token)('GET', '/tasks'), 200);
}));
