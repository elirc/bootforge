import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorResponse, status, validationError, withApp } from './_helpers.mjs';

test('POST /products creates a product and answers 201 with it', () => withApp(async ({ api, clock }) => {
  const res = await api('POST', '/products', { json: { sku: ' wid-001 ', name: '  Widget ', reorderPoint: 5 } });
  status(res, 201);
  const { id, ...rest } = res.json ?? {};
  assert.ok(Number.isInteger(id), 'The product should have a whole-number id.');
  assert.deepEqual(rest, { sku: 'WID-001', name: 'Widget', reorderPoint: 5, createdAt: clock() }, 'Answer { id, sku, name, reorderPoint, createdAt }, with the SKU trimmed and upper-cased and the name trimmed.');
  const defaults = await api('POST', '/products', { json: { sku: 'GAD-002', name: 'Gadget' } });
  status(defaults, 201);
  assert.equal(defaults.json.reorderPoint, 0, 'reorderPoint is optional and defaults to 0.');
}));

test('GET /products/:sku finds a product whatever the case of the SKU, and 404s otherwise', () => withApp(async ({ api }) => {
  const created = (await api('POST', '/products', { json: { sku: 'WID-001', name: 'Widget' } })).json;
  const found = await api('GET', '/products/wid-001');
  status(found, 200);
  assert.deepEqual(found.json, created);
  errorResponse(await api('GET', '/products/NOPE-404'), 404, 'not_found');
}));

test('invalid products are a 400 that names every bad field', () => withApp(async ({ api }) => {
  validationError(await api('POST', '/products', { json: {} }), ['sku', 'name']);
  validationError(await api('POST', '/products', { json: { sku: 'A!', name: 'x' } }), ['sku']);
  validationError(await api('POST', '/products', { json: { sku: 'OK-1', name: ' ' } }), ['name']);
  validationError(await api('POST', '/products', { json: { sku: 'OK-1', name: 'x', reorderPoint: -1 } }), ['reorderPoint']);
  validationError(await api('POST', '/products', { json: { sku: 'OK-1', name: 'x', reorderPoint: 2.5 } }), ['reorderPoint']);
  validationError(await api('POST', '/products', { json: { sku: 'X'.repeat(33), name: 'x' } }), ['sku']);
  const broken = await api('POST', '/products', { body: '{"sku":', headers: { 'content-type': 'application/json' } });
  errorResponse(broken, 400, 'invalid_json');
}));

test('a second product with the same SKU is a 409 sku_taken, in any case', () => withApp(async ({ api }) => {
  status(await api('POST', '/products', { json: { sku: 'WID-001', name: 'Widget' } }), 201);
  errorResponse(await api('POST', '/products', { json: { sku: 'wid-001', name: 'Copy' } }), 409, 'sku_taken');
}));

test('locations: POST /locations creates one, GET /locations lists them by code', () => withApp(async ({ api }) => {
  const east = await api('POST', '/locations', { json: { code: 'east', name: 'East store' } });
  status(east, 201);
  assert.equal(east.json.code, 'EAST', 'Location codes are upper-cased like SKUs.');
  status(await api('POST', '/locations', { json: { code: 'MAIN', name: 'Main warehouse' } }), 201);
  errorResponse(await api('POST', '/locations', { json: { code: 'Main', name: 'Again' } }), 409, 'code_taken');
  validationError(await api('POST', '/locations', { json: { code: 'x', name: '' } }), ['code', 'name']);
  const list = await api('GET', '/locations');
  status(list, 200);
  assert.deepEqual(list.json?.items?.map((item) => item.code), ['EAST', 'MAIN'], 'GET /locations should answer { items: [...] } ordered by code.');
  assert.deepEqual(Object.keys(list.json.items[0]).sort(), ['code', 'createdAt', 'id', 'name']);
}));
