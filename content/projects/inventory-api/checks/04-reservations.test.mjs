import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertCheckedWrite, errorResponse, move, status, stockAt, stocked, validationError, withApp } from './_helpers.mjs';

const MINUTE = 60_000;
const reserve = (api, qty, orderRef = 'order-1', extra = {}) => api('POST', '/reservations', { json: { sku: 'WID-001', location: 'MAIN', qty, orderRef, ...extra } });

test('POST /reservations holds stock for 15 minutes by default', () => withApp(async ({ api, clock }) => {
  await stocked(api);
  const res = await reserve(api, 4);
  status(res, 201);
  const { id, ...rest } = res.json;
  assert.ok(Number.isInteger(id));
  assert.deepEqual(rest, { sku: 'WID-001', location: 'MAIN', orderRef: 'order-1', qty: 4, status: 'held', expiresAt: clock() + 15 * MINUTE, createdAt: clock() }, 'Answer { id, sku, location, orderRef, qty, status, expiresAt, createdAt }; expiresAt is now() plus ttlSeconds (default 900).');
  const { here, total } = await stockAt(api, 'WID-001', 'MAIN');
  assert.deepEqual({ onHand: here.onHand, reserved: here.reserved, available: here.available }, { onHand: 10, reserved: 4, available: 6 }, 'GET /stock/:sku should show onHand, reserved and available per location.');
  assert.equal(total.available, 6, 'and the same three totals at the top level.');
  const short = await reserve(api, 30, 'order-2', { ttlSeconds: 120 });
  errorResponse(short, 409, 'insufficient_stock');
  const fits = await reserve(api, 6, 'order-2', { ttlSeconds: 120 });
  status(fits, 201);
  assert.equal(fits.json.expiresAt, clock() + 2 * MINUTE);
  errorResponse(await reserve(api, 1, 'order-3'), 409, 'insufficient_stock');
}));

test('a retried reservation does not reserve twice', () => withApp(async ({ api }) => {
  await stocked(api);
  const first = await reserve(api, 4);
  status(first, 201);
  const retry = await reserve(api, 4);
  status(retry, 200);
  assert.equal(retry.json.id, first.json.id, 'Sending the same orderRef, SKU and location again (a retry after a timeout) should answer 200 with the existing hold, not create a second one.');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.reserved, 4, 'After a retry, only 4 units should be reserved.');
  errorResponse(await reserve(api, 5), 409, 'reservation_exists');
}));

test('holds expire with the injected clock and stop counting', () => withApp(async ({ api, clock }) => {
  await stocked(api);
  const hold = (await reserve(api, 10)).json;
  errorResponse(await reserve(api, 1, 'order-2'), 409, 'insufficient_stock');
  clock.advance(15 * MINUTE);
  const expired = await api('GET', `/reservations/${hold.id}`);
  status(expired, 200);
  assert.equal(expired.json.status, 'expired', 'At expiresAt the hold is expired: compare with now(), never Date.now().');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.available, 10, 'An expired hold no longer reduces available stock.');
  status(await reserve(api, 10, 'order-2'), 201);
  const again = await reserve(api, 3, 'order-1');
  errorResponse(again, 409, 'insufficient_stock');
}));

test('fulfilling a hold ships it; an expired or closed hold cannot be fulfilled', () => withApp(async ({ api, clock }) => {
  await stocked(api);
  const hold = (await reserve(api, 4)).json;
  const done = await api('POST', `/reservations/${hold.id}/fulfil`);
  status(done, 200);
  assert.equal(done.json.status, 'fulfilled');
  const { here } = await stockAt(api, 'WID-001', 'MAIN');
  assert.deepEqual({ onHand: here.onHand, reserved: here.reserved, available: here.available }, { onHand: 6, reserved: 0, available: 6 }, 'Fulfilling records a ship movement and ends the hold, in one transaction.');
  errorResponse(await api('POST', `/reservations/${hold.id}/fulfil`), 409, 'reservation_closed');
  errorResponse(await reserve(api, 4), 409, 'reservation_closed');
  const late = (await reserve(api, 2, 'order-9')).json;
  clock.advance(16 * MINUTE);
  errorResponse(await api('POST', `/reservations/${late.id}/fulfil`), 409, 'reservation_expired');
  errorResponse(await api('POST', '/reservations/999999/fulfil'), 404, 'not_found');
}));

test('DELETE /reservations/:id releases a hold; releasing twice is fine', () => withApp(async ({ api }) => {
  await stocked(api);
  const hold = (await reserve(api, 4)).json;
  status(await api('DELETE', `/reservations/${hold.id}`), 204);
  status(await api('DELETE', `/reservations/${hold.id}`), 204);
  assert.equal((await api('GET', `/reservations/${hold.id}`)).json.status, 'released');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.reserved, 0);
  status(await reserve(api, 4), 201);
  errorResponse(await api('DELETE', '/reservations/999999'), 404, 'not_found');
}));

test('a shipment cannot take stock that is reserved', () => withApp(async ({ api }) => {
  await stocked(api);
  status(await reserve(api, 8), 201);
  errorResponse(await move(api, 'WID-001', 'MAIN', 'ship', 3), 409, 'insufficient_stock');
  status(await move(api, 'WID-001', 'MAIN', 'ship', 2), 201);
}));

test('the availability check and the insert run in one BEGIN IMMEDIATE transaction', () => withApp(async ({ api, log }) => {
  await stocked(api);
  status(await reserve(api, 2), 201);
  assertCheckedWrite(log, /INSERT\s+INTO\s+reservations/i, /FROM\s+(stock_movements|reservations)/i, 'POST /reservations');
}, { spy: true }));

test('invalid reservations are a 400 that names the bad fields', () => withApp(async ({ api }) => {
  await stocked(api);
  validationError(await api('POST', '/reservations', { json: { sku: 'WID-001', location: 'MAIN' } }), ['qty', 'orderRef']);
  validationError(await reserve(api, 1, 'o', { ttlSeconds: 5 }), ['ttlSeconds']);
  validationError(await api('POST', '/reservations', { json: { sku: 'NOPE-1', location: 'MOON', qty: 1, orderRef: 'o' } }), ['sku', 'location']);
}));
