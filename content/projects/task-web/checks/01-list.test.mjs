import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, cleanup, createFakeApi, expectTitles, load, mount, settle, until } from './_helpers.mjs';

afterEach(cleanup);

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

async function client(fetch) {
  const { createClient } = await load();
  return createClient({ baseUrl: BASE, fetch });
}

async function rejection(promise, what) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail(`${what} should reject, but it resolved.`);
}

test('src/api.js exports createClient and an ApiError class', async () => {
  const { ApiError } = await load();
  assert.equal(typeof ApiError, 'function', 'src/api.js must export a class named ApiError (class ApiError extends Error).');
  const error = new ApiError(404, 'not_found', 'Task not found.');
  assert.ok(error instanceof Error, 'ApiError must extend Error, so stack traces and instanceof Error work.');
  assert.equal(error.message, 'Task not found.', 'new ApiError(status, code, message) should set error.message.');
});

test('listTasks() sends GET <baseUrl>/tasks and resolves to the parsed body', async () => {
  const seen = [];
  const api = await client(async (url, init = {}) => { seen.push({ url: String(url), init }); return jsonResponse(200, { items: [{ id: 1, title: 'Write report' }], nextCursor: null }); });
  assert.equal(typeof api.listTasks, 'function', 'createClient() must return an object with a listTasks method.');
  const page = await api.listTasks();
  assert.equal(seen.length, 1, `listTasks() should call fetch once; it called it ${seen.length} times.`);
  assert.equal(seen[0].url, `${BASE}/tasks`, `listTasks() should request ${BASE}/tasks when the client was made with baseUrl "${BASE}".`);
  assert.equal(String(seen[0].init.method ?? 'GET').toUpperCase(), 'GET');
  assert.deepEqual(page, { items: [{ id: 1, title: 'Write report' }], nextCursor: null }, 'listTasks() should resolve to the JSON body, { items, nextCursor }.');
});

test('listTasks passes the AbortSignal it is given on to fetch', async () => {
  let signal;
  const api = await client(async (_url, init = {}) => { signal = init.signal; return jsonResponse(200, { items: [], nextCursor: null }); });
  const controller = new AbortController();
  await api.listTasks({}, { signal: controller.signal });
  assert.equal(signal, controller.signal, 'listTasks(params, { signal }) should pass the signal to fetch(url, { signal }).');
});

test('an answer that is not 2xx rejects with an ApiError carrying status, code and message', async () => {
  const { ApiError } = await load();
  const api = await client(async () => jsonResponse(404, { error: { code: 'not_found', message: 'Task not found.' } }));
  const error = await rejection(api.listTasks(), 'listTasks() on a 404 answer');
  assert.ok(error instanceof ApiError, `A 404 should reject with an ApiError, not ${error?.constructor?.name ?? typeof error}. fetch resolves for every HTTP status: check response.ok.`);
  assert.equal(error.status, 404, 'error.status should be the HTTP status.');
  assert.equal(error.code, 'not_found', 'error.code should come from the body: { "error": { "code" } }.');
  assert.equal(error.message, 'Task not found.', 'error.message should be the server\'s message.');
});

test('an error answer that is not JSON still rejects with an ApiError', async () => {
  const { ApiError } = await load();
  const api = await client(async () => new Response('<h1>Bad gateway</h1>', { status: 502, headers: { 'content-type': 'text/html' } }));
  const error = await rejection(api.listTasks(), 'listTasks() on a 502 HTML page');
  assert.ok(error instanceof ApiError, `A proxy's HTML error page should become an ApiError, not ${error?.name ?? typeof error}${error?.name === 'SyntaxError' ? ' (response.json() failed on the HTML)' : ''}.`);
  assert.equal(error.status, 502);
  assert.ok(typeof error.message === 'string' && error.message.length > 0, 'The ApiError still needs a message for people.');
});

test('a request that never gets an answer rejects with an ApiError whose status is 0', async () => {
  const { ApiError } = await load();
  const api = await client(async () => { throw new TypeError('fetch failed'); });
  const error = await rejection(api.listTasks(), 'listTasks() when the network is down');
  assert.ok(error instanceof ApiError, 'When fetch itself rejects (offline, server down), throw an ApiError so the app shows one kind of error.');
  assert.equal(error.status, 0, 'Use status 0 for "no answer at all".');
  assert.ok(error.message && error.message !== 'fetch failed', 'Give it a message a person understands, not "fetch failed".');
});

test('an aborted request rejects with the AbortError itself, not an ApiError', async () => {
  const { ApiError } = await load();
  const api = await client(async () => { throw new DOMException('This operation was aborted', 'AbortError'); });
  const error = await rejection(api.listTasks(), 'listTasks() when the request is aborted');
  assert.ok(!(error instanceof ApiError), 'Pass an AbortError on unchanged: the caller aborted on purpose and wants to ignore it.');
  assert.equal(error?.name, 'AbortError');
});

test('<App client> shows the titles from GET /tasks in a list named "Tasks"', async () => {
  const fake = createFakeApi({ tasks: ['Buy milk', 'Write report'] });
  await mount({ fake });
  await expectTitles(['Write report', 'Buy milk']);
  assert.equal(fake.strayCalls().length, 0, `The app requested ${fake.strayCalls()[0]?.url}; every request must go through the client it was given (baseUrl ${BASE}).`);
  assert.equal(fake.callsTo('GET', '/tasks').length, 1, 'The app should load the list once when it mounts.');
});

test('<App> aborts its request when it unmounts', async () => {
  const fake = createFakeApi({ tasks: ['Write report'] });
  fake.hold('GET', '/tasks');
  const { unmount } = await mount({ fake });
  await until(() => assert.equal(fake.callsTo('GET', '/tasks').length, 1, 'The app should request GET /tasks when it mounts.'));
  const [call] = fake.callsTo('GET', '/tasks');
  assert.ok(call.signal, 'The list request should carry an AbortSignal: create an AbortController in the effect and pass controller.signal.');
  unmount();
  await settle();
  assert.equal(call.signal.aborted, true, 'When the component unmounts, the effect cleanup should call controller.abort().');
});
