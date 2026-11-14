// Shared by the task-api checks. Not a check itself (checks are named NN-<step>.test.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const workspace = process.env.BOOTFORGE_WORKSPACE;
if (!workspace) throw new Error('BOOTFORGE_WORKSPACE is not set. Run the checks through the bf tool.');

export const inWorkspace = (...parts) => path.join(workspace, ...parts);

/** Imports a module from the learner's workspace, with an error that names the file. */
export async function load(relative) {
  const target = inWorkspace(relative);
  assert.ok(fs.existsSync(target), `${relative} does not exist in your project yet.`);
  try {
    return await import(pathToFileURL(target).href);
  } catch (error) {
    throw new Error(`${relative} could not be loaded: ${error.message}`);
  }
}

/** A clock the check controls. Call it for the time; advance(ms) moves it forward. */
export function fakeClock(start = 1_750_000_000_000) {
  let time = start;
  const now = () => time;
  now.advance = (ms) => { time += ms; return time; };
  return now;
}

export const PASSWORD = 'correct horse battery';

/**
 * Builds the learner's app with an in-memory database and a fake clock, serves it on a free
 * loopback port, runs `run`, and always shuts the server down.
 *
 * `api(method, path, { json, body, headers })` returns { status, headers, text, json }.
 * Once the project has sign-in (step 8), `api` is signed in as a fresh user so that the checks of
 * earlier steps keep passing; `anonymous` never sends a token; `signUp(email)` makes another user.
 */
export async function withApp(run) {
  const { createApp } = await load('src/app.js');
  assert.equal(typeof createApp, 'function', 'src/app.js must export a function named createApp.');
  const db = new DatabaseSync(':memory:');
  const clock = fakeClock();
  const app = createApp({ db, now: clock });
  assert.equal(typeof app?.listen, 'function', 'createApp({ db, now }) must return the Express app.');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  const client = (token) => async (method, url, { json, body, headers = {} } = {}) => {
    const all = { ...headers };
    if (json !== undefined) all['content-type'] = 'application/json';
    if (token) all.authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetch(base + url, { method, headers: all, body: json !== undefined ? JSON.stringify(json) : body, signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      if (error?.name === 'TimeoutError') throw new Error(`${method} ${url} did not answer within 20 seconds. Does every path through the handler send a response?`);
      throw new Error(`${method} ${url} failed before a response arrived: ${error?.cause?.message ?? error?.message}`);
    }
    const text = await response.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { /* Not JSON; checks look at `text`. */ }
    return { status: response.status, headers: response.headers, text, json: parsed, label: `${method} ${url}` };
  };

  const anonymous = client(null);
  /** Creates an account and a session. Returns null while the project has no POST /users yet. */
  const signUp = async (email, password = PASSWORD) => {
    const created = await anonymous('POST', '/users', { json: { email, password } });
    if (created.status === 404) return null;
    status(created, 201);
    const session = await anonymous('POST', '/sessions', { json: { email, password } });
    status(session, 201);
    assert.equal(typeof session.json?.token, 'string', 'POST /sessions must answer with { token, expiresAt }.');
    return { user: created.json, token: session.json.token, expiresAt: session.json.expiresAt, api: client(session.json.token) };
  };

  try {
    const account = await signUp('check@example.com');
    await run({ api: account ? account.api : anonymous, account, anonymous, client, signUp, db, clock });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try { db.close(); } catch { /* A check may have closed it on purpose. */ }
  }
}

/** The body on one line, short enough for a terminal. Express's HTML error pages are reduced to their message. */
function preview(res) {
  const html = /<pre>([\s\S]*?)<\/pre>/.exec(res.text);
  const text = (html ? html[1].replace(/<br>/g, ' ').replace(/&nbsp;/g, ' ') : res.text).replace(/\s+/g, ' ').trim();
  if (!text) return '(empty body)';
  return `${text.length > 240 ? `${text.slice(0, 240)}…` : text}${html ? ' (an Express HTML page, not JSON)' : ''}`;
}

/** Asserts the status code and shows the body the app actually sent when it differs. */
export function status(res, expected) {
  // assert.fail, not assert.equal: the message already says everything, and equal() would append a diff.
  if (res.status !== expected) assert.fail(`${res.label} should answer ${expected} but answered ${res.status}: ${preview(res)}`);
}

/** Asserts the project's error format: { error: { code, message, details? } }. */
export function errorResponse(res, expectedStatus, code) {
  status(res, expectedStatus);
  assert.ok(res.json && typeof res.json.error === 'object' && res.json.error !== null,
    `${res.label} should answer with JSON shaped { "error": { "code", "message" } } but sent: ${preview(res)}`);
  assert.equal(res.json.error.code, code, `${res.label} should use the error code "${code}" but used "${res.json.error.code}".`);
  assert.ok(typeof res.json.error.message === 'string' && res.json.error.message.length > 0, `${res.label}: error.message should be a sentence for humans.`);
  return res.json.error;
}

/**
 * Asserts a validation_failed error that names each of `fields` in its details. The house rule: 422 when the body
 * was read and a field breaks a rule; pass 400 for a request that cannot be read (a body that is not an object, or a
 * query parameter that does not parse).
 */
export function validationError(res, fields, expectedStatus = 422) {
  const error = errorResponse(res, expectedStatus, 'validation_failed');
  assert.ok(Array.isArray(error.details), `${res.label}: error.details should be a list of { field, message }.`);
  for (const field of fields) {
    const entry = error.details.find((problem) => problem?.field === field);
    assert.ok(entry, `${res.label}: error.details should include an entry for "${field}". It has: ${error.details.map((problem) => problem?.field).join(', ') || 'nothing'}.`);
    assert.ok(typeof entry.message === 'string' && entry.message.length > 0, `${res.label}: the "${field}" problem needs a message.`);
  }
  return error;
}

export const TASK_KEYS = ['id', 'ownerId', 'title', 'description', 'status', 'priority', 'dueDate', 'tags', 'version', 'createdAt', 'updatedAt', 'completedAt'];

/** Asserts that a response body is a task in the API's shape (camelCase, tags as an array). */
export function taskShape(task, label = 'The task') {
  assert.ok(task && typeof task === 'object' && !Array.isArray(task), `${label} should be a JSON object.`);
  for (const key of TASK_KEYS) assert.ok(key in task, `${label} is missing "${key}". The API speaks camelCase; column names stay in the database.`);
  assert.ok(Number.isInteger(task.id), `${label}: id should be a whole number.`);
  assert.ok(Array.isArray(task.tags), `${label}: tags should be an array, not the stored JSON text.`);
}

/** Creates a task through the API and returns it. */
export async function createTask(api, fields = {}) {
  const res = await api('POST', '/tasks', { json: { title: 'Write report', ...fields } });
  status(res, 201);
  return res.json;
}

export function columnsOf(db, table) {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
}
