import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { load, location, move, product, receive, status, validationError, withApp } from './_helpers.mjs';

const KEYWORDS = new Set(['WHERE', 'ON', 'JOIN', 'LEFT', 'INNER', 'CROSS', 'GROUP', 'ORDER', 'LIMIT', 'USING', 'AS', 'WINDOW', 'HAVING', 'UNION']);

/** The names stock_movements goes by in `sql`: the table name and any alias. */
function movementNames(sql) {
  const names = new Set(['stock_movements']);
  for (const match of sql.matchAll(/\bstock_movements\b(?:\s+(?:AS\s+)?([A-Za-z_]\w*))?/gi)) {
    if (match[1] && !KEYWORDS.has(match[1].toUpperCase())) names.add(match[1]);
  }
  return names;
}

async function planFor(params) {
  const { LOW_STOCK_SQL } = await load('src/reports.js');
  assert.equal(typeof LOW_STOCK_SQL, 'string', 'src/reports.js must export the report query as a string named LOW_STOCK_SQL.');
  const { migrate } = await load('src/db.js');
  const db = new DatabaseSync(':memory:');
  migrate(db);
  let rows;
  try { rows = db.prepare(`EXPLAIN QUERY PLAN ${LOW_STOCK_SQL}`).all(params); } catch (error) { assert.fail(`EXPLAIN QUERY PLAN of LOW_STOCK_SQL failed: ${error.message}. It should take one named parameter, :location (a location id, or null for all).`); }
  db.close();
  return { sql: LOW_STOCK_SQL, plan: rows.map((row) => row.detail) };
}

test('a migration adds an index that starts with stock_movements.product_id', async () => {
  const { migrate } = await load('src/db.js');
  const db = new DatabaseSync(':memory:');
  migrate(db);
  const indexes = db.prepare("SELECT name FROM pragma_index_list('stock_movements') WHERE origin = 'c'").all().map((row) => row.name);
  const leading = indexes.filter((name) => db.prepare('SELECT name FROM pragma_index_info(?) WHERE seqno = 0').get(name)?.name === 'product_id');
  assert.ok(leading.length, `stock_movements has no index whose first column is product_id (indexes: ${indexes.join(', ') || 'none'}). Add one in a new migration; (product_id, location_id, qty) also covers the location filter and the SUM.`);
});

test('EXPLAIN QUERY PLAN shows the report reads stock_movements through an index', async () => {
  for (const params of [{ location: null }, { location: 1 }]) {
    const { sql, plan } = await planFor(params);
    const names = movementNames(sql);
    const lines = plan.filter((detail) => [...names].some((name) => new RegExp(`^(SCAN|SEARCH) ${name}\\b`).test(detail)));
    assert.ok(lines.length, `The plan never mentions stock_movements. Plan:\n${plan.join('\n')}`);
    for (const detail of lines) {
      assert.match(detail, /USING (COVERING )?INDEX \w/, `The plan has "${detail}": a full scan of the ledger for every report, which gets slower with every movement ever recorded (an AUTOMATIC index is built and thrown away on each run). Make the query find movements by product_id so SQLite can use your index. Plan:\n${plan.join('\n')}`);
    }
  }
});

test('GET /reports/low-stock lists products at or below their reorder point, worst first', () => withApp(async ({ api }) => {
  await location(api, 'MAIN');
  await location(api, 'EAST');
  await product(api, 'WID-001', { reorderPoint: 5 });
  await product(api, 'GAD-002', { reorderPoint: 3 });
  await product(api, 'BOL-003', { reorderPoint: 10 });
  await product(api, 'NUT-004', { reorderPoint: 0 });
  await product(api, 'PIN-005', { reorderPoint: 3 });
  await receive(api, 'WID-001', 'MAIN', 5);
  await receive(api, 'GAD-002', 'MAIN', 8);
  await move(api, 'GAD-002', 'MAIN', 'ship', 6);
  await receive(api, 'BOL-003', 'EAST', 4);
  await receive(api, 'PIN-005', 'MAIN', 4);
  const res = await api('GET', '/reports/low-stock');
  status(res, 200);
  const rows = (res.json?.items ?? []).map((item) => `${item.sku} ${item.onHand}/${item.reorderPoint} short ${item.shortfall}`);
  assert.deepEqual(rows, ['BOL-003 4/10 short 6', 'GAD-002 2/3 short 1', 'WID-001 5/5 short 0'], 'Answer { items: [{ sku, name, onHand, reorderPoint, shortfall }] }: products whose on-hand is at or below the reorder point (equal counts as low), largest shortfall first, then by SKU. A reorder point of 0 means "never reorder".');
  const east = await api('GET', '/reports/low-stock?location=east');
  status(east, 200);
  assert.deepEqual(east.json.items.map((item) => `${item.sku} ${item.onHand}`), ['BOL-003 4', 'WID-001 0', 'GAD-002 0', 'PIN-005 0'], '?location= counts only that location’s stock.');
  validationError(await api('GET', '/reports/low-stock?location=MOON'), ['location']);
}));
