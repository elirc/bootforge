// Shared helpers for "Project: Inventory Manager".
// Every persistence exercise runs REAL in-memory SQLite (node:sqlite). Pure functions
// (validation, money math, CSV, reports) run as plain JavaScript. No server, no network.
export const COURSE = 'project-inventory';

/** A code test: name + body (+ optional JSON-serializable input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: an exported function signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Assert that mod exports a function. */
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');`;

/** Plain JSON copy of SQLite rows (null-prototype objects) for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Test prelude: a fresh real in-memory SQLite database named `db` with foreign keys on. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); " + PLAIN;

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

export const TABLES = {
  products:
    "CREATE TABLE products(id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE CHECK(length(sku) BETWEEN 3 AND 32), name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120), unit_cost_cents INTEGER NOT NULL CHECK(unit_cost_cents >= 0), price_cents INTEGER NOT NULL CHECK(price_cents >= 0), reorder_point INTEGER NOT NULL DEFAULT 0 CHECK(reorder_point >= 0), reorder_qty INTEGER NOT NULL DEFAULT 0 CHECK(reorder_qty >= 0), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)));",
  stock_movements:
    "CREATE TABLE stock_movements(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), kind TEXT NOT NULL CHECK(kind IN ('receive','ship','adjust','return')), qty INTEGER NOT NULL CHECK(qty <> 0), unit_cost_cents INTEGER, reason TEXT, ref TEXT, at INTEGER NOT NULL); CREATE INDEX movements_product_at ON stock_movements(product_id, at);",
  stock_levels:
    'CREATE TABLE stock_levels(product_id INTEGER PRIMARY KEY REFERENCES products(id), on_hand INTEGER NOT NULL DEFAULT 0 CHECK(on_hand >= 0), reserved INTEGER NOT NULL DEFAULT 0, CHECK(reserved >= 0 AND reserved <= on_hand));',
  reservations:
    "CREATE TABLE reservations(id INTEGER PRIMARY KEY, order_ref TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products(id), qty INTEGER NOT NULL CHECK(qty > 0), status TEXT NOT NULL DEFAULT 'held' CHECK(status IN ('held','fulfilled','released','expired')), expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, UNIQUE(order_ref, product_id));",
  alerts:
    "CREATE TABLE alerts(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), status TEXT NOT NULL CHECK(status IN ('open','resolved')), level INTEGER NOT NULL, opened_at INTEGER NOT NULL, resolved_at INTEGER); CREATE UNIQUE INDEX one_open_alert ON alerts(product_id) WHERE status = 'open';",
  audit_log:
    'CREATE TABLE audit_log(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER NOT NULL, before_json TEXT, after_json TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);',
};

const SEED =
  "INSERT INTO products(id, sku, name, unit_cost_cents, price_cents, reorder_point, reorder_qty) VALUES (1, 'WID-001', 'Widget', 250, 500, 10, 50), (2, 'GAD-002', 'Gadget', 1200, 2000, 5, 20), (3, 'BOL-003', 'Bolt', 5, 15, 100, 500);";

/** Test helpers available after the prelude (only use the ones whose tables exist). */
const HELPERS = [
  "const mv = (pid, kind, qty, at = 1, o = {}) => Number(db.prepare('INSERT INTO stock_movements(product_id, kind, qty, unit_cost_cents, reason, ref, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(pid, kind, qty, o.cost ?? null, o.reason ?? null, o.ref ?? null, at).lastInsertRowid);",
  "const setLevel = (pid, onHand, reserved = 0) => db.prepare('INSERT INTO stock_levels(product_id, on_hand, reserved) VALUES (?, ?, ?) ON CONFLICT(product_id) DO UPDATE SET on_hand = excluded.on_hand, reserved = excluded.reserved').run(pid, onHand, reserved);",
  "const stock = (pid, onHand, reserved = 0, at = 1) => { if (onHand) mv(pid, 'receive', onHand, at, { cost: 100 }); setLevel(pid, onHand, reserved); };",
  "const hold = (orderRef, pid, qty, expiresAt = 1000, status = 'held', createdAt = 1) => Number(db.prepare('INSERT INTO reservations(order_ref, product_id, qty, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(orderRef, pid, qty, status, expiresAt, createdAt).lastInsertRowid);",
  "const lvl = (pid) => plain(db.prepare('SELECT on_hand, reserved FROM stock_levels WHERE product_id = ?').get(pid) ?? null);",
  "const count = (table, where = '1') => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;",
].join(' ');

/**
 * Prelude: db + every project table except `without`, plus three seeded products
 * (1 WID-001 Widget 250/500 rp10 rq50, 2 GAD-002 Gadget 1200/2000 rp5 rq20, 3 BOL-003 Bolt 5/15 rp100 rq500)
 * and helpers mv, setLevel, stock, hold, lvl, count.
 */
export const P = (without = [], { seed = true } = {}) => {
  const sql = Object.entries(TABLES).filter(([k]) => !without.includes(k)).map(([, v]) => v).join(' ');
  return `${DB} db.exec(${JSON.stringify(sql)}); ${seed && !without.includes('products') ? `db.exec(${JSON.stringify(SEED)});` : ''} ${HELPERS}`;
};

/** Full schema prelude with seed products. */
export const INV = P();

/** A domain product with overrides. */
export const PRODUCT =
  "const product = (o = {}) => ({ id: 1, sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 50, active: true, ...o });";
