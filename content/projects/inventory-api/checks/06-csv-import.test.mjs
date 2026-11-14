import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorResponse, product, status, validationError, withApp } from './_helpers.mjs';

const upload = (api, csv, key = 'import-1', type = 'text/csv') => api('POST', '/imports/products', { body: csv, headers: { 'content-type': type, ...(key ? { 'idempotency-key': key } : {}) } });

const CSV = [
  'sku,name,reorder_point',
  'wid-001,Widget,5',
  '"BOL-003","Bolt, M6 (box of ""100"")",20',
  'BAD SKU,Broken,1',
  'GAD-002,,3',
  'NUT-004,Nut,-2',
  'GAD-002,Gadget,',
  'WID-001,Widget again,7',
  '',
].join('\r\n');

test('POST /imports/products creates and updates products from CSV and reports bad rows by line', () => withApp(async ({ api }) => {
  await product(api, 'GAD-002', { name: 'Old gadget name', reorderPoint: 9 });
  const res = await upload(api, CSV);
  status(res, 200);
  assert.equal(res.json?.created, 2, 'WID-001 and BOL-003 are new: created should be 2.');
  assert.equal(res.json?.updated, 1, 'GAD-002 already existed: updated should be 1.');
  const errors = (res.json?.errors ?? []).map(({ row, field }) => `${row}:${field}`).sort();
  assert.deepEqual(errors, ['4:sku', '5:name', '6:reorder_point', '8:sku'].sort(), 'errors should list { row, field, message } for each bad row. row is the line in the file (the header is line 1); field is the CSV column. A SKU that appears twice in one file is an error on its second line.');
  assert.ok(res.json.errors.every((error) => typeof error.message === 'string' && error.message), 'Every error needs a message.');
  const bolt = await api('GET', '/products/BOL-003');
  status(bolt, 200);
  assert.equal(bolt.json.name, 'Bolt, M6 (box of "100")', 'A quoted field may contain commas, and "" inside quotes is one quote character.');
  const gadget = (await api('GET', '/products/GAD-002')).json;
  assert.deepEqual([gadget.name, gadget.reorderPoint], ['Gadget', 0], 'An existing SKU is updated, and an empty reorder_point means 0.');
  assert.equal((await api('GET', '/products/WID-001')).json.name, 'Widget', 'The second WID-001 line was an error, so the first one wins.');
}));

test('the same Idempotency-Key with the same file replays the stored response', () => withApp(async ({ api, db }) => {
  const csv = 'sku,name\nWID-001,Widget\nGAD-002,Gadget\n';
  const first = await upload(api, csv, 'key-a');
  status(first, 200);
  // Someone renames a product between the original request and the retry.
  db.exec("UPDATE products SET name = 'Renamed' WHERE sku = 'WID-001'");
  const retry = await upload(api, csv, 'key-a');
  status(retry, 200);
  assert.deepEqual(retry.json, first.json, 'A retry with the same key and body must get the response of the first request ({ created: 2, ... }), not a fresh run of the import.');
  assert.equal(retry.headers.get('idempotent-replayed'), 'true', 'Mark a replayed response with the header Idempotent-Replayed: true.');
  assert.equal((await api('GET', '/products/WID-001')).json.name, 'Renamed', 'The retry must not apply the import a second time.');
  errorResponse(await upload(api, 'sku,name\nNEW-9,New\n', 'key-a'), 422, 'idempotency_key_reused');
  status(await upload(api, csv, 'key-b'), 200);
}));

test('an import needs an Idempotency-Key, a CSV body and a header with sku and name', () => withApp(async ({ api }) => {
  validationError(await upload(api, 'sku,name\nWID-001,Widget\n', null), ['Idempotency-Key']);
  validationError(await upload(api, 'name,price\nWidget,5\n', 'k1'), ['header']);
  validationError(await upload(api, '', 'k2'), ['body']);
  validationError(await upload(api, 'sku,name\n"WID-001,Widget\n', 'k3'), ['body']);
  assert.equal((await api('GET', '/products/WID-001')).status, 404, 'A rejected file must not import anything.');
  status(await upload(api, 'sku,name\nWID-001,Widget\n', 'k1'), 200);
}));
