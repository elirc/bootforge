import { test } from 'node:test';
import assert from 'node:assert/strict';
import { location, product, receive, status, validationError, withApp } from './_helpers.mjs';

async function list(api, url) {
  const res = await api('GET', url);
  status(res, 200);
  assert.ok(Array.isArray(res.json?.items) && 'nextCursor' in res.json, `${url} should answer { "items": [...], "nextCursor": ... } but sent: ${res.text.slice(0, 200)}`);
  return res.json;
}

/** Follows nextCursor until it is null; checks page sizes on the way. `between` runs after each page. */
async function allPages(api, path, limit, between = async () => {}) {
  const items = [];
  let cursor = null;
  for (let page = 1; page <= 50; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const body = await list(api, `${path}${sep}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    assert.ok(body.items.length <= limit, `Page ${page} has ${body.items.length} items but limit is ${limit}.`);
    items.push(...body.items);
    if (body.nextCursor === null) return items;
    assert.equal(typeof body.nextCursor, 'string', 'nextCursor should be a string, or null on the last page.');
    assert.equal(body.items.length, limit, `Page ${page} is not the last page, so it should be full.`);
    cursor = body.nextCursor;
    await between(page);
  }
  return assert.fail('Followed nextCursor for 50 pages without reaching the end. nextCursor must be null on the last page.');
}

test('GET /products pages through every product in SKU order', () => withApp(async ({ api }) => {
  assert.deepEqual(await list(api, '/products'), { items: [], nextCursor: null });
  const skus = ['P-07', 'P-01', 'P-05', 'P-03', 'P-02', 'P-06', 'P-04'].map((sku) => `SKU-${sku}`);
  for (const sku of skus) await product(api, sku);
  const items = await allPages(api, '/products', 3);
  assert.deepEqual(items.map((item) => item.sku), [...skus].sort(), 'Every product exactly once, ordered by SKU.');
  assert.equal((await list(api, '/products')).items.length, 7, 'Without ?limit the page size is 20.');
}));

test('products added while paging do not shift the pages (keyset, not OFFSET)', () => withApp(async ({ api }) => {
  for (const sku of ['B-01', 'B-02', 'B-03', 'B-04', 'B-05', 'B-06']) await product(api, sku);
  const items = await allPages(api, '/products', 2, async (page) => {
    // Lands before the cursor: with OFFSET, the next page would show B-02 a second time.
    if (page === 1) await product(api, 'A-00');
  });
  const seen = items.map((item) => item.sku);
  assert.equal(new Set(seen).size, seen.length, `A product appeared twice while paging: ${seen.join(', ')}. Page with WHERE sku > (the last SKU of the previous page), not OFFSET.`);
  assert.deepEqual(seen, ['B-01', 'B-02', 'B-03', 'B-04', 'B-05', 'B-06']);
}));

test('GET /movements pages newest first, can filter, and is stable while new movements arrive', () => withApp(async ({ api }) => {
  await location(api, 'MAIN');
  await location(api, 'EAST');
  await product(api, 'WID-001');
  await product(api, 'GAD-002');
  const ids = [];
  for (let i = 1; i <= 5; i++) ids.push((await receive(api, 'WID-001', i % 2 ? 'MAIN' : 'EAST', i)).id);
  ids.push((await receive(api, 'GAD-002', 'MAIN', 9)).id);
  const items = await allPages(api, '/movements', 2, async (page) => {
    if (page === 1) await receive(api, 'WID-001', 'MAIN', 100);
  });
  assert.deepEqual(items.map((item) => item.id), [...ids].reverse(), 'Movements come newest first (highest id first), each once. A movement recorded while paging belongs to the next first page, not the middle of this walk.');
  const first = items.find((item) => item.id === ids[0]);
  assert.deepEqual([first.sku, first.location, first.kind, first.qty], ['WID-001', 'MAIN', 'receive', 1], 'Each item is a movement: { id, sku, location, kind, qty, reason, ref, createdAt }.');
  const widgetsMain = await allPages(api, '/movements?sku=WID-001&location=MAIN', 10);
  assert.deepEqual(widgetsMain.map((item) => item.qty), [100, 5, 3, 1], '?sku= and ?location= filter the list.');
  validationError(await api('GET', '/movements?sku=NOPE-1'), ['sku']);
}));

test('a bad limit or cursor is a 400', () => withApp(async ({ api }) => {
  for (const limit of ['0', '101', 'ten', '2.5']) validationError(await api('GET', `/products?limit=${limit}`), ['limit']);
  validationError(await api('GET', '/products?cursor=not-a-cursor'), ['cursor']);
  validationError(await api('GET', '/movements?cursor=bm9wZQ'), ['cursor']);
  status(await api('GET', '/products?limit=100'), 200);
}));
