// Shared by the inventory-api checks. Not a check itself (checks are named NN-<step>.test.mjs).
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

/**
 * Wraps a DatabaseSync so the check can see every statement the app runs, and whether it ran inside
 * a transaction: log entries are { sql, tx, mode } where tx numbers the transaction (null outside one)
 * and mode is 'immediate' for BEGIN IMMEDIATE / EXCLUSIVE and 'deferred' for a plain BEGIN.
 */
export function spyOn(db) {
  const log = [];
  let tx = null;
  let mode = null;
  let count = 0;
  const note = (sql) => {
    const text = String(sql).trim();
    if (/^BEGIN\b/i.test(text)) { tx = ++count; mode = /^BEGIN\s+(IMMEDIATE|EXCLUSIVE)\b/i.test(text) ? 'immediate' : 'deferred'; }
    log.push({ sql: text, tx, mode: tx ? mode : null });
    if (/^(COMMIT|END|ROLLBACK)\b(?!\s+TO\b)/i.test(text)) { tx = null; mode = null; }
  };
  const wrapStatement = (statement, sql) => new Proxy(statement, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') return value;
      if (['run', 'get', 'all', 'iterate'].includes(prop)) return (...args) => { note(sql); return value.apply(target, args); };
      return value.bind(target);
    },
  });
  const proxy = new Proxy(db, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') return value;
      if (prop === 'exec') return (sql) => { note(sql); return value.call(target, sql); };
      if (prop === 'prepare') return (sql, ...rest) => wrapStatement(value.call(target, sql, ...rest), sql);
      return value.bind(target);
    },
  });
  return { db: proxy, log };
}

/**
 * Asserts that `writePattern` ran inside a BEGIN IMMEDIATE transaction, after a read matching
 * `readPattern` in the same transaction. `what` names the operation for the message.
 */
export function assertCheckedWrite(log, writePattern, readPattern, what) {
  const write = log.findLast((entry) => writePattern.test(entry.sql));
  assert.ok(write, `${what}: the check could not see the INSERT. Run your SQL through the db that createApp was given.`);
  assert.ok(write.tx, `${what}: the INSERT ran outside a transaction. Wrap the check ("is there enough?") and the write in one transaction, or two requests can both pass the check.`);
  assert.equal(write.mode, 'immediate', `${what}: use BEGIN IMMEDIATE, not a plain BEGIN. A deferred transaction only takes the write lock at its first write, so two requests can both read the same stock level first.`);
  const read = log.find((entry) => entry.tx === write.tx && readPattern.test(entry.sql) && log.indexOf(entry) < log.indexOf(write));
  assert.ok(read, `${what}: read the stock level inside the same transaction as the INSERT. A level read before BEGIN may already be out of date when you write.`);
}

/**
 * Builds the learner's app with an in-memory database and a fake clock, serves it on a free loopback
 * port, runs `run`, and always shuts the server down. With { spy: true } the app gets a spying db.
 * `api(method, path, { json, body, headers })` returns { status, headers, text, json, label }.
 */
export async function withApp(run, { spy = false, file = ':memory:', options = {} } = {}) {
  const { createApp } = await load('src/app.js');
  assert.equal(typeof createApp, 'function', 'src/app.js must export a function named createApp.');
  const db = new DatabaseSync(file);
  const watched = spy ? spyOn(db) : null;
  const clock = fakeClock();
  // `options` are extra createApp settings a later step adds (step 11: webhookSecret).
  const app = createApp({ ...options, db: watched ? watched.db : db, now: clock });
  assert.equal(typeof app?.listen, 'function', 'createApp({ db, now }) must return the Express app.');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const api = async (method, url, { json, body, headers = {} } = {}) => {
    const all = { ...headers };
    if (json !== undefined) all['content-type'] = 'application/json';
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
  try {
    await run({ api, db, clock, log: watched?.log ?? [] });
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
  if (res.status !== expected) assert.fail(`${res.label} should answer ${expected} but answered ${res.status}: ${preview(res)}`);
}

/** Asserts the project's error format: { error: { code, message, details? } }. */
export function errorResponse(res, expectedStatus, code) {
  status(res, expectedStatus);
  assert.ok(res.json && typeof res.json.error === 'object' && res.json.error !== null, `${res.label} should answer with JSON shaped { "error": { "code", "message" } } but sent: ${preview(res)}`);
  if (res.json.error.code !== code) assert.fail(`${res.label} should use the error code "${code}" but used "${res.json.error.code}".`);
  return res.json.error;
}

/** Asserts a 400 validation error that names each of `fields` in its details. */
export function validationError(res, fields) {
  const error = errorResponse(res, 400, 'validation_failed');
  assert.ok(Array.isArray(error.details), `${res.label}: error.details should be a list of { field, message }.`);
  for (const field of fields) {
    assert.ok(error.details.some((problem) => problem?.field === field), `${res.label}: error.details should include an entry for "${field}". It has: ${error.details.map((problem) => problem?.field).join(', ') || 'nothing'}.`);
  }
  return error;
}

export const columnsOf = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);

// ---- Building blocks through the API ----

export async function product(api, sku, fields = {}) {
  const res = await api('POST', '/products', { json: { sku, name: `Product ${sku}`, ...fields } });
  status(res, 201);
  return res.json;
}

export async function location(api, code, name = `Warehouse ${code}`) {
  const res = await api('POST', '/locations', { json: { code, name } });
  status(res, 201);
  return res.json;
}

export async function move(api, sku, where, kind, qty, extra = {}) {
  return api('POST', '/movements', { json: { sku, location: where, kind, qty, ...extra } });
}

export async function receive(api, sku, where, qty) {
  const res = await move(api, sku, where, 'receive', qty);
  status(res, 201);
  return res.json;
}

/** GET /stock/:sku, and the entry for one location (or a zero entry when the location has no stock). */
export async function stockAt(api, sku, where) {
  const res = await api('GET', `/stock/${sku}`);
  status(res, 200);
  const entry = (res.json.locations ?? []).find((row) => row.location === where);
  return { total: res.json, here: entry ?? { location: where, onHand: 0, reserved: 0, available: 0 } };
}

/** The usual starting point: two products and two locations, with 10 WID-001 received at MAIN. */
export async function stocked(api) {
  await product(api, 'WID-001', { reorderPoint: 5 });
  await product(api, 'GAD-002', { reorderPoint: 2 });
  await location(api, 'MAIN', 'Main warehouse');
  await location(api, 'EAST', 'East store');
  await receive(api, 'WID-001', 'MAIN', 10);
}
