import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertCheckedWrite, errorResponse, status, stockAt, stocked, validationError, withApp } from './_helpers.mjs';

const transfer = (api, qty, extra = {}) => api('POST', '/transfers', { json: { sku: 'WID-001', from: 'MAIN', to: 'EAST', qty, ...extra } });

test('POST /transfers moves stock between locations as two movements with one ref', () => withApp(async ({ api, db }) => {
  await stocked(api);
  const res = await transfer(api, 4, { ref: 'move-77' });
  status(res, 201);
  assert.equal(res.json.ref, 'move-77');
  assert.deepEqual([res.json.sku, res.json.from, res.json.to, res.json.qty], ['WID-001', 'MAIN', 'EAST', 4], 'Answer { ref, sku, from, to, qty, ... }.');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.onHand, 6);
  assert.equal((await stockAt(api, 'WID-001', 'EAST')).here.onHand, 4);
  const legs = db.prepare("SELECT kind, qty, ref FROM stock_movements WHERE kind LIKE 'transfer_%' ORDER BY id").all().map((row) => ({ ...row }));
  assert.deepEqual(legs, [{ kind: 'transfer_out', qty: -4, ref: 'move-77' }, { kind: 'transfer_in', qty: 4, ref: 'move-77' }], 'A transfer is a transfer_out at the source and a transfer_in at the destination, sharing one ref.');
  const generated = await transfer(api, 1);
  status(generated, 201);
  assert.ok(typeof generated.json.ref === 'string' && generated.json.ref.length > 0, 'Without a ref in the body, generate one, so the two legs can always be matched.');
}));

test('a transfer cannot take more than is available at the source, reservations included', () => withApp(async ({ api }) => {
  await stocked(api);
  errorResponse(await transfer(api, 11), 409, 'insufficient_stock');
  status(await api('POST', '/reservations', { json: { sku: 'WID-001', location: 'MAIN', qty: 7, orderRef: 'order-1' } }), 201);
  errorResponse(await transfer(api, 4), 409, 'insufficient_stock');
  status(await transfer(api, 3), 201);
  assert.equal((await stockAt(api, 'WID-001', 'EAST')).here.onHand, 3);
}));

test('a transfer that fails half-way leaves no trace, and the next one works', () => withApp(async ({ api, db }) => {
  await stocked(api);
  // Make the second leg fail inside the database, after the first leg was written.
  db.exec("CREATE TRIGGER fail_transfer_in BEFORE INSERT ON stock_movements WHEN NEW.kind = 'transfer_in' BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
  const failed = await transfer(api, 4);
  errorResponse(failed, 500, 'internal');
  const outs = db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE kind = 'transfer_out'").get().n;
  assert.equal(outs, 0, 'The transfer_out leg was kept although the transfer_in leg failed: 4 units vanished. Write both legs in one transaction and roll back on any error.');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.onHand, 10);
  db.exec('DROP TRIGGER fail_transfer_in');
  const next = await transfer(api, 4);
  status(next, 201);
}));

test('both legs and the availability check run in one BEGIN IMMEDIATE transaction', () => withApp(async ({ api, log }) => {
  await stocked(api);
  status(await transfer(api, 2), 201);
  assertCheckedWrite(log, /INSERT\s+INTO\s+stock_movements/i, /FROM\s+stock_movements/i, 'POST /transfers');
  const inserts = log.filter((entry) => /INSERT\s+INTO\s+stock_movements/i.test(entry.sql)).slice(-2);
  assert.equal(inserts.length, 2);
  assert.ok(inserts[0].tx && inserts[0].tx === inserts[1].tx, 'Both legs must be written in the same transaction.');
}, { spy: true }));

test('invalid transfers are a 400 that names the bad fields', () => withApp(async ({ api }) => {
  await stocked(api);
  validationError(await transfer(api, 0), ['qty']);
  validationError(await transfer(api, 1, { to: 'MAIN' }), ['to']);
  validationError(await transfer(api, 1, { from: 'MOON', to: 'MARS', sku: 'NOPE-1' }), ['sku', 'from', 'to']);
}));
