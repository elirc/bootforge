import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { assertCheckedWrite, columnsOf, errorResponse, load, move, receive, status, stockAt, stocked, validationError, withApp } from './_helpers.mjs';

test('a migration adds the stock_movements table, and it is append-only', async () => {
  const { migrate } = await load('src/db.js');
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const columns = columnsOf(db, 'stock_movements');
  for (const column of ['id', 'product_id', 'location_id', 'kind', 'qty', 'reason', 'ref', 'created_at']) {
    assert.ok(columns.includes(column), `stock_movements is missing the column ${column}. It has: ${columns.join(', ') || 'no table at all'}. Add it as migration 2; never edit migration 1.`);
  }
  db.exec("INSERT INTO products (sku, name, created_at) VALUES ('WID-001', 'Widget', 1); INSERT INTO locations (code, name, created_at) VALUES ('MAIN', 'Main', 1);");
  db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) VALUES (1, 1, 'receive', 5, 1)");
  assert.throws(() => db.exec('UPDATE stock_movements SET qty = 50'), /append-only|abort/i, 'Updating a movement must fail. Add a BEFORE UPDATE trigger that calls RAISE(ABORT, ...).');
  assert.throws(() => db.exec('DELETE FROM stock_movements'), /append-only|abort/i, 'Deleting a movement must fail. Add a BEFORE DELETE trigger that calls RAISE(ABORT, ...).');
  assert.throws(() => db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) VALUES (1, 1, 'receive', 0, 1)"), 'A movement of 0 units means nothing: CHECK (qty <> 0).');
  assert.throws(() => db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) VALUES (1, 1, 'ship', 3, 1)"), 'A ship movement takes units away, so its qty is negative. Add a CHECK that ties the sign of qty to the kind.');
  assert.throws(() => db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) VALUES (1, 1, 'steal', 3, 1)"), "Add CHECK (kind IN ('receive', 'ship', 'adjust', 'transfer_out', 'transfer_in')).");
  assert.throws(() => db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) VALUES (99, 1, 'receive', 3, 1)"), 'product_id should REFERENCES products(id) (and foreign keys must be on).');
});

test('POST /movements records receipts and shipments, and answers with the new on-hand', () => withApp(async ({ api, clock }) => {
  await stocked(api);
  const shipped = await move(api, 'wid-001', 'main', 'ship', 3, { ref: 'order-1' });
  status(shipped, 201);
  const { id, ...rest } = shipped.json;
  assert.ok(Number.isInteger(id));
  assert.deepEqual(rest, { sku: 'WID-001', location: 'MAIN', kind: 'ship', qty: -3, reason: null, ref: 'order-1', createdAt: clock(), onHand: 7 }, 'Answer the movement as stored (a shipment of 3 is qty -3) plus onHand at that location afterwards.');
  const { total, here } = await stockAt(api, 'WID-001', 'MAIN');
  assert.equal(here.onHand, 7);
  assert.equal(total.onHand, 7, 'GET /stock/:sku answers { sku, onHand, locations: [{ location, onHand }] }.');
}));

test('on-hand is derived from the ledger, not stored separately', () => withApp(async ({ api, db }) => {
  await stocked(api);
  // A movement written straight into the ledger must show up: a cached number would miss it.
  db.exec("INSERT INTO stock_movements (product_id, location_id, kind, qty, created_at) SELECT p.id, l.id, 'receive', 4, 1 FROM products p, locations l WHERE p.sku = 'WID-001' AND l.code = 'EAST'");
  const { total, here } = await stockAt(api, 'WID-001', 'EAST');
  assert.equal(here.onHand, 4, 'GET /stock/:sku should compute on-hand as SUM(qty) of the movements. Keeping a separate counter means two numbers that can disagree.');
  assert.equal(total.onHand, 14);
  assert.deepEqual(total.locations.map((row) => row.location), ['EAST', 'MAIN'], 'List the locations ordered by code.');
}));

test('shipping more than is on hand is a 409 and records nothing', () => withApp(async ({ api }) => {
  await stocked(api);
  const error = errorResponse(await move(api, 'WID-001', 'MAIN', 'ship', 11), 409, 'insufficient_stock');
  assert.ok(error.message, 'Say how many are available.');
  errorResponse(await move(api, 'WID-001', 'MAIN', 'adjust', -11, { reason: 'count' }), 409, 'insufficient_stock');
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.onHand, 10, 'A refused movement must not change the stock.');
  status(await move(api, 'WID-001', 'MAIN', 'ship', 10), 201);
  assert.equal((await stockAt(api, 'WID-001', 'MAIN')).here.onHand, 0, 'Shipping exactly what is on hand is fine.');
}));

test('the stock check and the insert run in one BEGIN IMMEDIATE transaction', () => withApp(async ({ api, log }) => {
  await stocked(api);
  status(await move(api, 'WID-001', 'MAIN', 'ship', 2), 201);
  assertCheckedWrite(log, /INSERT\s+INTO\s+stock_movements/i, /FROM\s+stock_movements/i, 'POST /movements');
}, { spy: true }));

test('invalid movements are a 400 that names the bad fields', () => withApp(async ({ api }) => {
  await stocked(api);
  validationError(await move(api, 'WID-001', 'MAIN', 'steal', 1), ['kind']);
  validationError(await move(api, 'WID-001', 'MAIN', 'receive', 0), ['qty']);
  validationError(await move(api, 'WID-001', 'MAIN', 'ship', -2), ['qty']);
  validationError(await move(api, 'WID-001', 'MAIN', 'receive', 1.5), ['qty']);
  validationError(await move(api, 'WID-001', 'MAIN', 'adjust', -1), ['reason']);
  validationError(await move(api, 'NOPE-1', 'MOON', 'receive', 1), ['sku', 'location']);
  status(await move(api, 'WID-001', 'MAIN', 'adjust', -1, { reason: 'damaged' }), 201);
  errorResponse(await api('GET', '/stock/NOPE-1'), 404, 'not_found');
}));
