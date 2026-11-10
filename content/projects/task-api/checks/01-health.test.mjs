import { test } from 'node:test';
import assert from 'node:assert/strict';
import { status, withApp } from './_helpers.mjs';

test('src/app.js exports createApp({ db, now }), which returns the Express app', () => withApp(async () => {}));

test('GET /health answers 200 with JSON that says status "ok"', () => withApp(async ({ anonymous }) => {
  const res = await anonymous('GET', '/health');
  status(res, 200);
  assert.match(res.headers.get('content-type') ?? '', /application\/json/, 'GET /health should send JSON. Use res.json(...).');
  assert.equal(res.json?.status, 'ok', `GET /health should send { "status": "ok", ... } but sent: ${res.text}`);
}));

test('GET /health reports the time from the injected clock, not from Date.now()', () => withApp(async ({ anonymous, clock }) => {
  const first = await anonymous('GET', '/health');
  assert.equal(first.json?.time, clock(), `"time" should be the value of now(), ${clock()}, but was ${first.json?.time}.`);
  clock.advance(60_000);
  const second = await anonymous('GET', '/health');
  assert.equal(second.json?.time, clock(), 'Call now() inside the handler, so each request sees the current time.');
}));

test('responses do not advertise Express (no X-Powered-By header)', () => withApp(async ({ anonymous }) => {
  const res = await anonymous('GET', '/health');
  assert.equal(res.headers.get('x-powered-by'), null, "Turn the header off with app.disable('x-powered-by').");
}));
