// Test helpers: one app per test, with its own in-memory database and a clock the test controls.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';

export const MINUTE = 60_000;

/** Runs `body({ call, clock })` against a fresh app on a free port, and always shuts it down. */
export async function withApp(body) {
  let time = 1_750_000_000_000;
  const clock = { now: () => time, advance: (ms) => { time += ms; } };
  const db = new DatabaseSync(':memory:');
  const server = createApp({ db, now: clock.now }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { json, text, headers = {} } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : text,
      signal: AbortSignal.timeout(5000),
    });
    const raw = await response.text();
    return { status: response.status, headers: response.headers, body: raw ? JSON.parse(raw) : null };
  };
  try {
    await body({ call, clock });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

/** Arrange helpers: they assert on success so a broken setup fails loudly, not as a confusing later assertion. */
export async function created(promise) {
  const res = await promise;
  assert.equal(res.status, 201, `setup failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function warehouse(call) {
  await created(call('POST', '/locations', { json: { code: 'MAIN', name: 'Main warehouse' } }));
  await created(call('POST', '/locations', { json: { code: 'EAST', name: 'East store' } }));
  await created(call('POST', '/products', { json: { sku: 'WID-001', name: 'Widget', reorderPoint: 5 } }));
}

export const receive = (call, qty, location = 'MAIN', sku = 'WID-001') => created(call('POST', '/movements', { json: { sku, location, kind: 'receive', qty } }));
export const reserve = (call, qty, orderRef, extra = {}) => call('POST', '/reservations', { json: { sku: 'WID-001', location: 'MAIN', qty, orderRef, ...extra } });
export const stock = async (call, location = 'MAIN') => (await call('GET', '/stock/WID-001')).body.locations.find((row) => row.location === location);
