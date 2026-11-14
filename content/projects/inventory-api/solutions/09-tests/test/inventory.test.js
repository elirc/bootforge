import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MINUTE, created, receive, reserve, stock, warehouse, withApp } from './helpers.js';

test('shipping more than is available is refused and changes nothing', () => withApp(async ({ call }) => {
  await warehouse(call);
  await receive(call, 5);
  const res = await call('POST', '/movements', { json: { sku: 'WID-001', location: 'MAIN', kind: 'ship', qty: 6 } });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'insufficient_stock');
  assert.equal((await stock(call)).onHand, 5);
}));

test('shipping exactly what is on hand empties the location', () => withApp(async ({ call }) => {
  await warehouse(call);
  await receive(call, 5);
  await created(call('POST', '/movements', { json: { sku: 'WID-001', location: 'MAIN', kind: 'ship', qty: 5 } }));
  assert.equal((await stock(call)).onHand, 0);
}));

test('a retried reservation returns the same hold and reserves once', () => withApp(async ({ call }) => {
  await warehouse(call);
  await receive(call, 10);
  const first = await reserve(call, 4, 'order-1');
  const retry = await reserve(call, 4, 'order-1');
  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.id, first.body.id);
  assert.equal((await stock(call)).reserved, 4);
}));

test('an expired hold frees its stock for another order', () => withApp(async ({ call, clock }) => {
  await warehouse(call);
  await receive(call, 10);
  await created(reserve(call, 10, 'order-1', { ttlSeconds: 60 }));
  assert.equal((await reserve(call, 1, 'order-2')).status, 409);
  clock.advance(MINUTE);
  assert.equal((await reserve(call, 10, 'order-2')).status, 201);
}));

test('a hold is not expired one millisecond before expiresAt', () => withApp(async ({ call, clock }) => {
  await warehouse(call);
  await receive(call, 3);
  const hold = await created(reserve(call, 3, 'order-1', { ttlSeconds: 60 }));
  clock.advance(MINUTE - 1);
  assert.equal((await call('GET', `/reservations/${hold.id}`)).body.status, 'held');
  assert.equal((await stock(call)).available, 0);
}));

test('a transfer cannot move reserved units', () => withApp(async ({ call }) => {
  await warehouse(call);
  await receive(call, 10);
  await created(reserve(call, 8, 'order-1'));
  const res = await call('POST', '/transfers', { json: { sku: 'WID-001', from: 'MAIN', to: 'EAST', qty: 3 } });
  assert.equal(res.status, 409);
  assert.equal((await stock(call, 'MAIN')).onHand, 10);
}));

test('paging through products shows each one exactly once', () => withApp(async ({ call }) => {
  for (const sku of ['AAA-1', 'BBB-2', 'CCC-3', 'DDD-4', 'EEE-5']) await created(call('POST', '/products', { json: { sku, name: sku } }));
  const seen = [];
  let cursor = null;
  do {
    const res = await call('GET', `/products?limit=2${cursor ? `&cursor=${cursor}` : ''}`);
    seen.push(...res.body.items.map((item) => item.sku));
    cursor = res.body.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, ['AAA-1', 'BBB-2', 'CCC-3', 'DDD-4', 'EEE-5']);
}));

test('retrying an import with the same key replays the first response', () => withApp(async ({ call }) => {
  const upload = () => call('POST', '/imports/products', { text: 'sku,name\nWID-001,Widget\nGAD-002,Gadget\n', headers: { 'content-type': 'text/csv', 'idempotency-key': 'k-1' } });
  const first = await upload();
  const retry = await upload();
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { created: 2, updated: 0, errors: [] });
  assert.deepEqual(retry.body, first.body);
  assert.equal(retry.headers.get('idempotent-replayed'), 'true');
}));

test('a product exactly at its reorder point is reported as low stock', () => withApp(async ({ call }) => {
  await warehouse(call);
  await receive(call, 5);
  const res = await call('GET', '/reports/low-stock');
  assert.deepEqual(res.body.items.map((item) => [item.sku, item.onHand, item.shortfall]), [['WID-001', 5, 0]]);
}));
